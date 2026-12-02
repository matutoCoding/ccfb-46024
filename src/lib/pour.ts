// 出水校验：壶嘴口低于壶口时，水未到壶口就先从壶嘴溢出 → 必须提示
import type { Accessory, PotDesign, PourCheck } from '../types';

/**
 * 壶嘴尖端高度 = 安装高度 + 伸出长度 × sin(仰角)
 */
export function spoutTipY(spout: Accessory): number {
  const rad = (spout.angle * Math.PI) / 180;
  return spout.attachY + spout.length * Math.sin(rad);
}

export function checkPour(design: PotDesign, spout?: Accessory): PourCheck {
  if (!spout) {
    return {
      ok: false,
      spoutTipY: NaN,
      rimY: design.rimY,
      diff: NaN,
      message: '尚未安装壶嘴，无法校验出水',
    };
  }
  const tipY = spoutTipY(spout);
  const diff = tipY - design.rimY;
  const ok = diff >= 0;
  return {
    ok,
    spoutTipY: tipY,
    rimY: design.rimY,
    diff,
    message: ok
      ? `壶嘴口高于壶口 ${diff.toFixed(1)}mm，出水正常`
      : `壶嘴口低于壶口 ${Math.abs(diff).toFixed(1)}mm，注水未满即从壶嘴溢出，请抬高壶嘴仰角或上移安装位`,
  };
}
