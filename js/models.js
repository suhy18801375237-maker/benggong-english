// 人物 3D 模型（GLB，带骨骼和动作）。没登记的人物用 world3d 里程序化拼的小人。
// 模型来路：AI 概念图（Z-Image，Apache-2.0）→ 抠图（BiRefNet，MIT）→ 图生 3D（TRELLIS，MIT）→ Blender 脚本减面、绑骨、做动作（tools/blender/chibi_rig.py）。
// 登记表 models_data.js 由 tools/gen/batch.mjs 生成；每个模型的提示词、种子、许可证记在 design/asset-log.md。
import { MODEL_FILES } from './models_data.js';
import { CAST } from './cast.js';
export const MODEL_DIR = 'assets/chars/';

// 键：人物 id（cast.js）；群演 'xiunv#2' 取 # 前；没有专属模型的群演借同一 art 的模型（门生、门客 → official）
// 主角按位分取 me0…me9 里不超过当前位分的最高一档
export function modelFor(id, rank) {
  const key = String(id).split('#')[0];
  if (key === 'me') {
    for (let r = Math.min(9, Math.max(0, Math.round(rank ?? 0))); r >= 0; r--) if (MODEL_FILES['me' + r]) return MODEL_DIR + MODEL_FILES['me' + r];
    return null;
  }
  if (MODEL_FILES[key]) return MODEL_DIR + MODEL_FILES[key];
  const art = CAST[key] && CAST[key].art;
  return art && MODEL_FILES[art] ? MODEL_DIR + MODEL_FILES[art] : null;
}
