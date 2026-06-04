# Replicate 推理包

## 本地测试

```bash
# 1. 复制模型（约 260MB）
./prepare_models.sh

# 2. 本地推理
cog predict -i image=@/path/to/test.jpg -i areas="0.88,0.99,0.15,0.85" -i mode=sttn-auto
```

## 推送到 Replicate

```bash
cog login
cog push r8.im/<你的用户名>/vsr-watermark
```

推送后在 Replicate 控制台复制 **Model version ID**，填入 Worker 环境变量 `REPLICATE_MODEL_VERSION`。
