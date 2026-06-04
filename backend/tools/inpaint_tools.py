import multiprocessing
import cv2
import numpy as np

from backend.config import config

def batch_generator(data, max_batch_size):
    """
    根据data大小，生成最大长度不超过max_batch_size的均匀批次数据
    """
    n_samples = len(data)
    # 尝试找到一个比MAX_BATCH_SIZE小的batch_size，以使得所有的批次数量尽量接近
    batch_size = max_batch_size
    num_batches = n_samples // batch_size

    # 处理最后一批可能不足batch_size的情况
    # 如果最后一批少于其他批次，则减小batch_size尝试平衡每批的数量
    while n_samples % batch_size < batch_size / 2.0 and batch_size > 1:
        batch_size -= 1  # 减小批次大小
        num_batches = n_samples // batch_size

    # 生成前num_batches个批次
    for i in range(num_batches):
        yield data[i * batch_size:(i + 1) * batch_size]

    # 将剩余的数据作为最后一个批次
    last_batch_start = num_batches * batch_size
    if last_batch_start < n_samples:
        yield data[last_batch_start:]

def create_mask(size, coords_list):
    mask = np.zeros(size, dtype="uint8")
    if coords_list:
        for coords in coords_list:
            xmin, xmax, ymin, ymax = coords
            # 为了避免框过小，放大10个像素
            x1 = xmin - config.subtitleAreaDeviationPixel.value
            if x1 < 0:
                x1 = 0
            y1 = ymin - config.subtitleAreaDeviationPixel.value
            if y1 < 0:
                y1 = 0
            x2 = xmax + config.subtitleAreaDeviationPixel.value
            y2 = ymax + config.subtitleAreaDeviationPixel.value
            cv2.rectangle(mask, (x1, y1),
                          (x2, y2), (255, 255, 255), thickness=-1)
    return mask


def sub_areas_to_mask_coords(sub_areas):
    """将 (ymin, ymax, xmin, xmax) 选区转为 create_mask 用的坐标列表。"""
    coords = []
    for ymin, ymax, xmin, xmax in sub_areas:
        coords.append((xmin, xmax, ymin, ymax))
    return coords


def merge_masks(*masks: np.ndarray) -> np.ndarray:
    out = np.zeros_like(masks[0], dtype=np.uint8)
    for m in masks:
        out = np.maximum(out, _mask_to_uint8(m))
    return out


def expand_faint_watermark_mask(frame_bgr: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """
    在渐变底上扩充半透明浅色水印（如「豆包AI生成」）的 mask，避免只擦文字核心留下灰晕。
    """
    m = _mask_to_uint8(mask).copy()
    if m.max() == 0:
        return mask
    pad = max(20, config.subtitleAreaDeviationPixel.value * 2)
    h, w = frame_bgr.shape[:2]
    bbox = mask_bounding_box(m, pad, h, w)
    if bbox is None:
        return dilate_mask_area(mask, pad // 2)
    y1, y2, x1, x2 = bbox
    patch = frame_bgr[y1:y2, x1:x2]
    patch_m = m[y1:y2, x1:x2].copy()
    if not is_planar_gradient_background(patch, patch_m):
        dilated = dilate_mask_area(patch_m, pad // 2)
        m[y1:y2, x1:x2] = _mask_to_uint8(dilated)
        return m[:, :, None] if mask.ndim == 3 else m

    gray = cv2.cvtColor(patch, cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=31, sigmaY=31)
    residual = gray - bg
    known = patch_m > 127
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (pad | 1, pad | 1))
    near = cv2.dilate(known.astype(np.uint8), k) > 0
    faint = (np.abs(residual) > 2.0) & (np.abs(residual) < 35.0) & near
    patch_m[faint] = 255
    patch_m = cv2.dilate(patch_m, k)
    m[y1:y2, x1:x2] = patch_m
    return m[:, :, None] if mask.ndim == 3 else m

def get_inpaint_area_by_mask(W, H, h, mask, multiple=1):
    """
    获取字幕去除区域，根据mask来确定需要填补的区域和高度，
    并根据模型要求调整区域大小为指定倍数
    
    Args:
        W: 图像宽度
        H: 图像高度
        h: 检测区域高度
        mask: 遮罩图像
        multiple: 区域尺寸需要满足的倍数，默认为1
    
    Returns:
        调整后的绘画区域列表，格式为[(ymin, ymax, xmin, xmax), ...]
    """
    # 存储绘画区域的列表
    inpaint_area = []
    
    # 如果mask全为0，直接返回空列表
    if np.all(mask == 0):
        return inpaint_area
    
    # 使用连通组件分析找出mask中的所有孤岛
    # 首先确保mask是二值图像
    binary_mask = (mask > 0).astype(np.uint8) * 255
    
    # 查找连通组件
    num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(binary_mask, connectivity=8)
    
    # 跳过背景（标签0）
    island_info = []
    for i in range(1, num_labels):
        # 获取当前孤岛的统计信息
        x = stats[i, cv2.CC_STAT_LEFT]
        y = stats[i, cv2.CC_STAT_TOP]
        w = stats[i, cv2.CC_STAT_WIDTH]
        height = stats[i, cv2.CC_STAT_HEIGHT]
        area = stats[i, cv2.CC_STAT_AREA]
        
        # 忽略太小的区域（可能是噪点）
        if area < 10:
            continue
        
        # 保存孤岛信息：顶部y坐标，底部y坐标，中心点y坐标，面积，标签
        center_y = int(centroids[i][1])
        island_info.append((y, y + height, center_y, area, i))
    
    # 如果没有有效孤岛，返回空列表
    if not island_info:
        return inpaint_area
    
    # 按中心点y坐标排序孤岛
    island_info.sort(key=lambda x: x[2])
    
    # 尝试合并孤岛
    merged_islands = []
    current_group = [island_info[0]]
    
    for i in range(1, len(island_info)):
        # 当前组的范围
        min_y = min([island[0] for island in current_group])
        max_y = max([island[1] for island in current_group])
        
        # 当前孤岛
        top_y, bottom_y, center_y, _, _ = island_info[i]
        
        # 计算如果添加当前孤岛，新组的范围
        new_min_y = min(min_y, top_y)
        new_max_y = max(max_y, bottom_y)
        
        # 检查是否有mask连接当前组和新孤岛
        has_connection = False
        if max_y < top_y:  # 只有当前组在新孤岛上方时才需要检查连接
            # 检查两个区域之间是否有mask像素
            middle_region = binary_mask[max_y:top_y, :]
            if np.any(middle_region > 0):
                has_connection = True
        else:  # 重叠或相邻
            has_connection = True
        
        # 检查合并后的高度是否在h范围内，并且有连接
        if new_max_y - new_min_y <= h and has_connection:
            # 可以合并
            current_group.append(island_info[i])
        else:
            # 无法合并，保存当前组并开始新组
            merged_islands.append(current_group)
            current_group = [island_info[i]]
    
    # 添加最后一个组
    merged_islands.append(current_group)
    
    # 为每个合并后的组创建区域
    for group in merged_islands:
        # 获取组内所有孤岛的范围
        min_y = min([island[0] for island in group])
        max_y = max([island[1] for island in group])
        
        # 计算组的中心点
        center_y = sum([island[2] for island in group]) // len(group)
        
        # 确保区域高度精确等于h
        half_h = h // 2
        
        # 从中心点向上下扩展，确保高度为h
        ymin = max(0, center_y - half_h)
        ymax = ymin + h  # 确保高度精确等于h
        
        # 如果超出图像底部，从底部向上调整
        if ymax > H:
            ymax = H
            ymin = max(0, H - h)  # 确保高度为h
        
        # 检查是否包含了所有孤岛
        if ymin > min_y or ymax < max_y:
            # 如果区域不能完全包含所有孤岛，尝试调整位置但保持高度为h
            if max_y - min_y <= h:
                # 孤岛总高度不超过h，可以调整位置使其完全包含
                ymin = min_y
                ymax = ymin + h
                # 如果超出底部，从底部向上调整
                if ymax > H:
                    ymax = H
                    ymin = max(0, H - h)
            else:
                # 孤岛总高度超过h，无法完全包含，优先包含中心区域
                # 计算孤岛的中心
                island_center = (min_y + max_y) // 2
                ymin = max(0, island_center - half_h)
                ymax = ymin + h
                # 如果超出底部，从底部向上调整
                if ymax > H:
                    ymax = H
                    ymin = max(0, H - h)
        
        # 使用完整宽度
        xmin = 0
        xmax = W
        
        # 调整区域大小为指定倍数
        if multiple > 1:
            # 计算区域高度
            height = ymax - ymin
            # 计算需要调整的高度，使其成为multiple的倍数
            remainder = height % multiple
            
            if remainder != 0:
                # 需要调整的像素数
                adjust_pixels = multiple - remainder
                
                # 计算区域中心点
                center_y = (ymin + ymax) / 2
                
                # 优先对称扩展
                if ymin - adjust_pixels/2 >= 0 and ymax + adjust_pixels/2 <= H:
                    # 对称扩展
                    ymin = int(center_y - height/2 - adjust_pixels/2)
                    ymax = int(center_y + height/2 + adjust_pixels/2)
                # 如果对称扩展会超出边界，尝试对称缩小
                elif height > multiple:  # 确保缩小后高度至少为multiple
                    # 对称缩小
                    ymin = int(center_y - (height - remainder)/2)
                    ymax = int(center_y + (height - remainder)/2)
                # 如果无法对称调整，则尝试单边调整
                else:
                    # 向下扩展
                    if ymax + adjust_pixels <= H:
                        ymax += adjust_pixels
                    # 向上扩展
                    elif ymin - adjust_pixels >= 0:
                        ymin -= adjust_pixels
                    # 如果都不行，则尝试缩小区域
                    elif height > multiple:
                        ymax = ymin + height - remainder
            
            # 调整宽度，确保是multiple的倍数
            width = xmax - xmin
            remainder_w = width % multiple
            
            if remainder_w != 0:
                # 需要调整的像素数
                adjust_pixels_w = multiple - remainder_w
                
                # 计算中心点，对称缩小
                center_x = (xmin + xmax) / 2
                xmin = int(center_x - (width - remainder_w)/2)
                xmax = int(center_x + (width - remainder_w)/2)
        
        # 将该区域添加到列表中，格式为(ymin, ymax, xmin, xmax)
        area = (int(ymin), int(ymax), int(xmin), int(xmax))
        if area not in inpaint_area:
            inpaint_area.append(area)
    
    return inpaint_area  # 返回绘画区域列表，格式为[(ymin, ymax, xmin, xmax), ...]


def rgb_patch_to_bgr(comp: np.ndarray) -> np.ndarray:
    """STTN 推理结果为 RGB，转为 OpenCV 使用的 BGR。"""
    comp = comp.astype(np.uint8)
    if comp.ndim == 2:
        return comp
    return cv2.cvtColor(comp, cv2.COLOR_RGB2BGR)


def _mask_to_uint8(mask_area: np.ndarray) -> np.ndarray:
    m = mask_area[:, :, 0] if mask_area.ndim == 3 else mask_area
    if m.max() <= 1:
        m = (m > 0).astype(np.uint8) * 255
    return m.astype(np.uint8)


def dilate_mask_area(mask_area: np.ndarray, pixels: int) -> np.ndarray:
    if pixels <= 0:
        return mask_area
    m = _mask_to_uint8(mask_area)
    k = pixels * 2 + 1
    dilated = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    if mask_area.ndim == 3:
        return dilated[:, :, None]
    return dilated


def match_patch_color_to_surroundings(comp_bgr: np.ndarray, region_bgr: np.ndarray,
                                      mask_area: np.ndarray, ring_width: int = 7) -> np.ndarray:
    """将修复块的颜色对齐到 mask 外一圈的背景，减轻发灰/色偏。"""
    m = _mask_to_uint8(mask_area) > 0
    if not np.any(m):
        return comp_bgr
    k = max(3, ring_width * 2 + 1)
    dilated = cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))) > 0
    ring = dilated & (~m)
    if ring.sum() < 12:
        return comp_bgr
    target = region_bgr[ring].astype(np.float32).mean(axis=0)
    source = comp_bgr[m].astype(np.float32).mean(axis=0)
    corrected = comp_bgr.astype(np.float32) + (target - source)
    return np.clip(corrected, 0, 255).astype(np.uint8)


def opencv_inpaint_region(region_bgr: np.ndarray, mask_area: np.ndarray, radius: int = 7) -> np.ndarray:
    m = _mask_to_uint8(mask_area)
    if m.max() == 0:
        return region_bgr.copy()
    return cv2.inpaint(region_bgr, m, radius, cv2.INPAINT_NS)


def mask_bounding_box(mask_area: np.ndarray, pad: int = 0, h_max: int = None, w_max: int = None):
    """返回 mask 外接矩形 (y1, y2, x1, x2)，无有效像素时返回 None。"""
    m = _mask_to_uint8(mask_area) > 0
    ys, xs = np.where(m)
    if len(ys) == 0:
        return None
    y1, y2 = int(ys.min()), int(ys.max()) + 1
    x1, x2 = int(xs.min()), int(xs.max()) + 1
    y1 = max(0, y1 - pad)
    x1 = max(0, x1 - pad)
    if h_max is not None:
        y2 = min(h_max, y2 + pad)
    if w_max is not None:
        x2 = min(w_max, x2 + pad)
    return y1, y2, x1, x2


def _ring_around_mask(mask_area: np.ndarray, ring_width: int = 12):
    m = (_mask_to_uint8(mask_area) > 0)
    k = max(3, ring_width * 2 + 1)
    dilated = cv2.dilate(
        m.astype(np.uint8),
        cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)),
    ) > 0
    return m, dilated & (~m)


def is_planar_gradient_background(region_bgr: np.ndarray, mask_area: np.ndarray,
                                  ring_width: int = 16) -> bool:
    """判断 mask 周围是否为平滑渐变背景（适合平面颜色外推）。"""
    m, ring = _ring_around_mask(mask_area, ring_width)
    if ring.sum() < 40:
        return False
    ring_pixels = region_bgr[ring].astype(np.float64)
    if ring_pixels.std(axis=0).mean() > 14.0:
        return False
    ys, xs = np.where(ring)
    design = np.column_stack([ys.astype(np.float64), xs.astype(np.float64), np.ones(len(ys))])
    for c in range(3):
        coef, _, rank, _ = np.linalg.lstsq(design, ring_pixels[:, c], rcond=1e-4)
        if rank < 2 or not np.all(np.isfinite(coef)):
            return ring_pixels.std(axis=0).mean() < 14.0
        pred = design @ coef
        if not np.all(np.isfinite(pred)) or np.abs(pred - ring_pixels[:, c]).mean() > 6.0:
            return False
    return True


def fill_planar_gradient(region_bgr: np.ndarray, mask_area: np.ndarray,
                           ring_width: int = 16) -> np.ndarray:
    """用周围像素拟合 bgr = a*y + b*x + c，填充 mask 区域（适合纯色/渐变底）。"""
    m, ring = _ring_around_mask(mask_area, ring_width)
    if not np.any(m):
        return region_bgr.copy()
    out = region_bgr.copy().astype(np.float32)
    if ring.sum() < 20:
        return region_bgr.copy()
    ys, xs = np.where(ring)
    design = np.column_stack([ys.astype(np.float64), xs.astype(np.float64), np.ones(len(ys))])
    fill_ys, fill_xs = np.where(m)
    fill_design = np.column_stack([
        fill_ys.astype(np.float64),
        fill_xs.astype(np.float64),
        np.ones(len(fill_ys)),
    ])
    for c in range(3):
        z = region_bgr[:, :, c][ring].astype(np.float64)
        coef, _, rank, _ = np.linalg.lstsq(design, z, rcond=1e-4)
        if rank < 2 or not np.all(np.isfinite(coef)):
            mean_color = z.mean()
            out[fill_ys, fill_xs, c] = mean_color
        else:
            filled = fill_design @ coef
            out[fill_ys, fill_xs, c] = np.where(np.isfinite(filled), filled, z.mean())
    return np.clip(out, 0, 255).astype(np.uint8)


def mask_coverage(mask_area: np.ndarray) -> float:
    m = _mask_to_uint8(mask_area) > 0
    if m.size == 0:
        return 0.0
    return float(np.count_nonzero(m)) / m.size


def finalize_inpaint_comp(region_bgr: np.ndarray, mask_area: np.ndarray,
                          neural_comp_bgr: np.ndarray = None) -> np.ndarray:
    """
    合成最终修复块：平滑渐变底优先平面外推，角落小水印不用 STTN，字幕条带仍可用 STTN。
    """
    if neural_comp_bgr is not None and neural_comp_bgr.shape[:2] != region_bgr.shape[:2]:
        neural_comp_bgr = cv2.resize(neural_comp_bgr, (region_bgr.shape[1], region_bgr.shape[0]))
    coverage = mask_coverage(mask_area)
    pad = max(6, config.subtitleAreaDeviationPixel.value)
    dilated = dilate_mask_area(mask_area, pad)

    if is_planar_gradient_background(region_bgr, mask_area) or coverage < 0.06:
        return fill_planar_gradient(region_bgr, dilated)

    opencv_comp = opencv_inpaint_region(region_bgr, dilated, radius=11)
    if neural_comp_bgr is None or coverage < 0.12:
        comp = opencv_comp
    elif coverage < 0.30:
        comp = (
            fill_planar_gradient(region_bgr, dilated).astype(np.float32) * 0.55
            + opencv_comp.astype(np.float32) * 0.45
        ).astype(np.uint8)
    elif coverage < 0.45:
        comp = (
            opencv_comp.astype(np.float32) * 0.65 + neural_comp_bgr.astype(np.float32) * 0.35
        ).astype(np.uint8)
    else:
        comp = neural_comp_bgr
    return match_patch_color_to_surroundings(comp, region_bgr, mask_area)


def blend_roi_into_frame(frame: np.ndarray, y1: int, y2: int, x1: int, x2: int,
                         comp_bgr: np.ndarray, mask_area: np.ndarray,
                         feather_radius: int = None) -> None:
    """将修复结果按 mask 融合到帧的指定矩形 ROI。"""
    region = frame[y1:y2, x1:x2]
    if comp_bgr is not None and comp_bgr.shape[:2] != region.shape[:2]:
        comp_bgr = cv2.resize(comp_bgr, (region.shape[1], region.shape[0]))
    comp_bgr = finalize_inpaint_comp(region, mask_area, neural_comp_bgr=comp_bgr)

    if feather_radius is None:
        feather_radius = 0 if is_planar_gradient_background(region, mask_area) else 7

    m = dilate_mask_area(mask_area, 1).astype(np.float32)
    if m.ndim == 2:
        m = m[:, :, np.newaxis]
    if m.max() > 1:
        m /= 255.0
    if feather_radius > 0 and m.max() > 0:
        k = max(3, feather_radius | 1)
        m = cv2.GaussianBlur(m, (k, k), 0)
        peak = float(m.max())
        if peak > 0:
            m /= peak
    if m.ndim == 2:
        m = m[:, :, np.newaxis]
    blended = m * comp_bgr.astype(np.float32) + (1.0 - m) * region.astype(np.float32)
    frame[y1:y2, x1:x2] = np.clip(blended, 0, 255).astype(np.uint8)


def blend_patch_into_frame(frame: np.ndarray, ymin: int, ymax: int, comp_bgr: np.ndarray,
                           mask_area: np.ndarray, feather_radius: int = 9,
                           neural_comp_bgr: np.ndarray = None) -> None:
    """按 mask 将修复条带融合回 BGR 帧（原地修改 frame）。"""
    blend_roi_into_frame(
        frame, ymin, ymax, 0, frame.shape[1], comp_bgr, mask_area, feather_radius=feather_radius
    )


def expand_frame_ranges(frame_ranges, backward_frame_count, forward_frame_count):
    """
    扩展帧区间列表，向前和向后扩展指定的帧数，并确保区间连续性
    
    Args:
        frame_ranges: 帧区间列表，格式为[(start1, end1), (start2, end2), ...]
        backward_frame_count: 向前扩展的帧数
        forward_frame_count: 向后扩展的帧数
        
    Returns:
        扩展后的帧区间列表，保证连续性
    """
    if not frame_ranges:
        return []
    
    # 按起始帧排序
    sorted_ranges = sorted(frame_ranges)
    expanded_ranges = []
    
    for i, (start, end) in enumerate(sorted_ranges):
        # 向前扩展，但不能小于1
        new_start = max(1, start - backward_frame_count)
        
        # 向后扩展
        new_end = end + forward_frame_count
        
        # 检查是否与下一个区间重叠
        if i < len(sorted_ranges) - 1:
            next_start = sorted_ranges[i + 1][0]
            
            # 如果扩展后的结束帧超过了下一个区间的起始帧
            if new_end >= next_start:
                # 计算中点
                mid_point = (end + next_start) // 2
                
                # 如果区间是连续的(相差1)，则对半平分
                if next_start - end == 1:
                    new_end = end  # 保持原结束帧
                else:
                    # 非连续区间，限制扩展到下一个区间起始帧减去backward_frame_count
                    max_expand = next_start - 1  # 确保不会与下一个区间重叠
                    new_end = min(new_end, max_expand)
        
        # 确保与前一个区间不重叠
        if expanded_ranges:
            prev_end = expanded_ranges[-1][1]
            if new_start <= prev_end:
                # 如果新区间的开始小于等于前一个区间的结束，调整开始位置
                new_start = prev_end + 1
        
        # 确保区间有效（开始不大于结束）
        if new_start <= new_end:
            expanded_ranges.append((new_start, new_end))
        else:
            # 如果调整后区间无效，保留原始区间
            expanded_ranges.append((start, end))
    
    return expanded_ranges

def is_frame_number_in_ab_sections(frame_no, ab_sections):
    """
    检查给定的帧号是否在指定的A/B区间内。

    Args:
        frame_no: 要检查的帧号
        ab_sections: 包含A/B区间的列表，格式为[range(start, end), ...]

    Returns:
        如果帧号在A/B区间内，返回True；否则返回False。
    """
    if ab_sections is None:
        return True
    if len(ab_sections) <= 0:
        return True
    for section in ab_sections:
        if frame_no in section:
            return True
    return False

if __name__ == '__main__':
    multiprocessing.set_start_method("spawn")
