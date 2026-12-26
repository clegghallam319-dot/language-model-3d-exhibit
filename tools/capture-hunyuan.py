"""将本地混元对同一个晚饭问题的前向计算导出成离线展项数据。无需网络。"""
import argparse
import hashlib
import json
import os
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
import torch
import transformers
from transformers import AutoModelForCausalLM, AutoTokenizer

if transformers.__version__ == "4.57.6":
    # 此版本会尝试导入可选的音频、图像依赖。固定文本实验不需要它们。
    from transformers.utils import import_utils
    import_utils._librosa_available = False
    import_utils._torchvision_available = False

ROOT = Path(__file__).resolve().parents[1]
QUESTION = json.loads((ROOT / "src/data/demo/lesson.json").read_text("utf-8"))["question"]
ANSWER_INSTRUCTION = "请用一句话回答，只推荐一种，不要解释。"
OUT = ROOT / "src/hunyuan/sample.json"
WEIGHTS_SHA = "a754f42f019f47a8da96c34552b56b5482c1a6a2c29efcdaf9fecdcaeb2401d2"
TOKENIZER_SHA = "74186d78208d63b25f33f91b9daac2900f29ae678a198b131c889e87710870e4"
PREFIXES = ["", "可以做一碗番茄", "可以做一道番茄"]


def verify(path, expected):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(8388608), b""):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError(f"模型或词表版本不匹配 {path.name}")


def observe(model, ids):
    """验证整行计算，再保留展项所用的切片。"""
    block = model.model.layers[0]
    tensors = {}

    def save(name):
        def hook(_, args, result):
            tensors[name] = result[0] if isinstance(result, tuple) else result
        return hook

    modules = dict(embedding=model.model.embed_tokens, attn=block.self_attn,
                   input=block.post_attention_layernorm, up=block.mlp.up_proj,
                   gate=block.mlp.gate_proj, output=block.mlp, residual=block)
    handles = [layer.register_forward_hook(save(key)) for key, layer in modules.items()]
    try:
        result = model(input_ids=ids, output_attentions=True, use_cache=False)
    finally:
        for h in handles:
            h.remove()
    t = tensors
    close = torch.testing.assert_close
    close(t["embedding"], model.model.embed_tokens.weight[ids])
    close(t["input"], block.post_attention_layernorm(t["embedding"] + t["attn"]))
    t["gated"] = torch.nn.functional.silu(t["gate"]) * t["up"]
    close(t["output"], block.mlp.down_proj(t["gated"]))
    close(t["residual"], t["embedding"] + t["attn"] + t["output"])
    heads = result.attentions[0][0]
    close(heads.sum(-1), torch.ones_like(heads.sum(-1)))
    assert not heads.triu(1).any()
    return t, heads.double().mean(0), result.logits[0, -1]


def candidates(tokenizer, logits):
    # 整个词表归一化，不能只对展示的三个词元做 softmax。
    prob = logits.double().softmax(-1)
    top = prob.topk(3).indices.tolist()
    return [dict(id=i, text=tokenizer.decode([i]), p=prob[i].item()) for i in top]


@torch.inference_mode()
def capture(path):
    verify(path / "model.safetensors", WEIGHTS_SHA)
    verify(path / "tokenizer.json", TOKENIZER_SHA)
    torch.set_num_threads(min(8, os.cpu_count() or 1))
    tok = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(
        path, local_files_only=True, trust_remote_code=False, use_safetensors=True,
        attn_implementation="eager", dtype=torch.float32,
    ).eval()
    cfg = model.config

    def encode(s):
        return tok.encode(s, add_special_tokens=False)

    def last_logits(seq):
        return model(input_ids=torch.tensor([seq]), use_cache=False).logits[0, -1]

    prompt = tok.apply_chat_template([dict(role="user", content=QUESTION + ANSWER_INSTRUCTION)], tokenize=False,
                                     add_generation_prompt=True, enable_thinking=False)
    seq = encode(prompt)
    body = encode(QUESTION)
    # 演示键盘只拆问句。附加要求也送入模型，并单独记录其真实词元编号。
    instruction = encode(ANSWER_INSTRUCTION)
    start = seq.index(body[0])
    end = start + len(body) + len(instruction)
    assert seq[start:end] == body + instruction
    t, mean, logits = observe(model, torch.tensor([seq]))
    assert not mean[start:start + len(body), start + len(body):].any()
    tokens = []
    sizes = dict(embedding=4, attn=4, input=4, up=6, gate=6, gated=6, output=4, residual=4)
    for j, token_id in enumerate(body):
        pos = start + j
        row = {k: t[k][0, pos, :width].tolist() for k, width in sizes.items()}
        tokens.append(dict(id=token_id, text=tok.decode([token_id]),
                           control=mean[pos, :start].sum().item(),
                           weights=mean[pos, start:start + len(body)].tolist(), **row))
    assert "".join(t["text"] for t in tokens) == QUESTION

    # 模型贪心生成的两个格式词元在正文前，避免把它们当成答案内容。
    a = int(logits.argmax())
    b = int(last_logits(seq + [a]).argmax())
    assert tok.decode([a, b]) == "<answer>\n"
    answer_start = seq + [a, b]

    def branch(context, depth):
        choices = candidates(tok, last_logits(context))
        if depth > 1:
            for item in choices:
                if item["id"] != model.generation_config.eos_token_id:
                    # 直接追加选中的 token ID，保证历史词元不会被重新切分。
                    item["next"] = branch(context + [item["id"]], depth - 1)
        return choices

    paths = []
    for prefix in PREFIXES:
        ids = encode(prefix)
        assert encode(prompt + "<answer>\n" + prefix) == answer_start + ids
        paths.append(dict(prefix=prefix, ids=ids, choices=branch(answer_start + ids, 3)))
        print(prefix or "回答开头", [(v["text"], round(v["p"] * 100, 4)) for v in paths[-1]["choices"]])
    return dict(model="tencent/Hunyuan-0.5B-Instruct", sha256=WEIGHTS_SHA, tokenizer=TOKENIZER_SHA,
                torch=torch.__version__, transformers=transformers.__version__, question=QUESTION,
                answerInstruction=ANSWER_INSTRUCTION, instructionIds=instruction,
                before=seq[:start], after=seq[end:], answerStart=[a, b],
                layers=cfg.num_hidden_layers, heads=cfg.num_attention_heads,
                hidden=cfg.hidden_size, mid=cfg.intermediate_size, vocab=cfg.vocab_size,
                tokens=tokens, paths=paths)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="本地 Hunyuan-0.5B-Instruct 目录")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    sample = capture(args.model)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(sample, ensure_ascii=False, indent=2, allow_nan=False) + "\n",
                        encoding="utf-8", newline="\n")
