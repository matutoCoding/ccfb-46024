// 业务链路冒烟：六种壶型 × 泥料换算 × 出水校验 × 尺寸图字符串
import { LIBRARY_DESIGNS, LIBRARY_CLAYS, LIBRARY_ACCESSORIES } from '../src/data/seed';
import { designCapacity } from '../src/lib/volume';
import { firedDimensions, requiredGreenCapacity } from '../src/lib/firing';
import { checkPour } from '../src/lib/pour';
import { buildDimensionSvg } from '../src/lib/dimensions';

let fail = 0;
console.log('壶型 | 泥坯ml | 误差ml | 配泥料 | 烧成ml | 出水');
for (const d of LIBRARY_DESIGNS) {
  const v = designCapacity(d);
  const clay = LIBRARY_CLAYS.find((c) => c.id === d.clayId)!;
  const fired = firedDimensions(d, clay, v);
  const spout = LIBRARY_ACCESSORIES.find((a) => a.id === d.spoutId)!;
  const pour = checkPour(d, spout);
  const svg = buildDimensionSvg(d, clay);
  const svgOk = svg.startsWith('<?xml') && svg.includes('</svg>') && svg.length > 1000;
  const ok = v.pass1ml && pour.ok && svgOk && fired.firedCapacity > 50 && fired.firedCapacity < 600;
  if (!ok) fail++;
  console.log(
    `${ok ? '✓' : '✗'} ${d.name} | ${v.capacityIntegral.toFixed(1)} | ${v.errorMl.toFixed(3)} | ${clay.name} | ${fired.firedCapacity.toFixed(1)} | ${pour.ok ? '合格' : '不合格'} | SVG ${svgOk ? 'ok' : 'BAD'}`,
  );
}

// 反推：目标烧成 250ml → 泥坯容量，再正推回 250
const c = LIBRARY_CLAYS[1]; // 朱泥 18%
const green = requiredGreenCapacity(250, c.shrinkage);
const back = green * (1 - c.shrinkage) ** 3;
const roundtrip = Math.abs(back - 250) < 1e-9;
console.log(`\n朱泥目标 250ml → 泥坯需 ${green.toFixed(2)}ml → 回算 ${back.toFixed(3)}ml ${roundtrip ? '✓' : '✗'}`);
if (!roundtrip) fail++;

// 人为制造一个低嘴，验证报警
const bad = { ...LIBRARY_DESIGNS[0] };
const lowSpout = { ...LIBRARY_ACCESSORIES.find((a) => a.id === bad.spoutId)!, angle: -20 };
const badPour = checkPour(bad, lowSpout);
console.log(`低嘴校验：${badPour.ok ? '✗ 应报警未报' : '✓ 正确报警 — ' + badPour.message}`);
if (badPour.ok) fail++;

console.log(fail === 0 ? '\n✅ 业务链路全部通过' : `\n❌ ${fail} 项失败`);
process.exit(fail === 0 ? 0 : 1);
