import CropScene, { SceneLabel } from './CropScene'

const LABELS: SceneLabel[] = []
export default function CottonBranch({ counts, labels = LABELS }: { counts: Record<string, number>; labels?: SceneLabel[] }) {
  const Leaf = ({ x, y, r, s = 1, c = '#5f8f6a' }: { x: number; y: number; r: number; s?: number; c?: string }) => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><path d="M0 0V-24" stroke="#7a5a48" strokeWidth="4" /><path d="M0 -20C-22 -14 -46 -22 -62 -44C-44 -48 -40 -56 -40 -66C-48 -82 -48 -96 -40 -112C-24 -100 -16 -94 -10 -92C-10 -112 -6 -128 0 -142C6 -128 10 -112 10 -92C16 -94 24 -100 40 -112C48 -96 48 -82 40 -66C40 -56 44 -48 62 -44C46 -22 22 -14 0 -20Z" fill={c} /><path d="M0 -22V-128M0 -30L-34 -96M0 -30L34 -96M0 -26L-50 -44M0 -26L50 -44" stroke="#a9ccab" strokeWidth="1.7" fill="none" /></g>
  )
  const Boll = ({ x, y, s = 1, r = 0 }: { x: number; y: number; s?: number; r?: number }) => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {[-64, -28, 28, 64].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 24C-13 6 -12 -34 0 -78C12 -34 13 6 0 24Z" fill="#8a6246" />)}
      {([[-30, -22, 33], [30, -22, 33], [0, -46, 35], [0, -6, 34], [-16, -34, 28], [17, -34, 28]] as const).map(([cx, cy, k], i) => <circle key={i} cx={cx} cy={cy} r={k} fill={i % 2 ? '#ffffff' : '#f4f3ee'} />)}
      <path d="M-46 -30C-34 -44 -20 -42 -14 -30M12 -60C24 -64 34 -56 34 -44M-8 -8C2 -18 16 -16 22 -4M-30 -4C-24 -12 -16 -12 -10 -6M-22 -62C-14 -70 -4 -70 2 -62" stroke="#d5d8df" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M-8 26C-22 18 -30 8 -34 -4C-16 6 -6 12 0 14C6 12 16 6 34 -4C30 8 22 18 8 26Z" fill="#6f4d37" />
    </g>
  )
  return (
    <CropScene counts={counts} labels={labels} listClass="bg-[#16243d] text-white" stage="max-w-[800px] lg:h-[720px]">
      {(dim) => (
        <svg viewBox="0 0 800 720" className="block h-auto w-full lg:h-full" role="img" aria-label="A cotton branch with open bolls, a flower and a green boll, its fibre drawn out into thread">
          <rect width="800" height="720" fill="#22375c" className="lg:hidden" />
          <g className="plant-sway" style={{ transformOrigin: '400px 700px' }}>
            <g style={dim('stem', 'boll')} fill="none" stroke="#8a6246" strokeLinecap="round"><path d="M404 720C396 560 412 380 396 150" strokeWidth="11" /><path d="M402 520C350 490 300 470 262 420" strokeWidth="7" /><path d="M404 440C460 420 510 396 548 340" strokeWidth="7" /><path d="M400 320C360 296 330 270 312 234" strokeWidth="6" /><path d="M400 250C440 232 466 210 484 176" strokeWidth="6" /><path d="M403 600C450 590 490 580 524 556" strokeWidth="6" /></g>
            <g style={dim('leaf')}><Leaf x={398} y={170} r={-6} s={0.86} c="#6fa07a" /><Leaf x={352} y={492} r={-104} s={0.86} /><Leaf x={470} y={420} r={104} s={0.8} c="#6fa07a" /><Leaf x={362} y={300} r={-70} s={0.7} c="#4f7f5c" /><Leaf x={404} y={600} r={-74} s={0.72} c="#4f7f5c" /></g>
            <g style={dim('fibre', 'boll')}><Boll x={258} y={400} s={1.22} r={-14} /><Boll x={556} y={318} s={1.32} r={12} /></g>
            <g style={dim('flower')} transform="translate(306 214) rotate(-16)">{[-70, -34, 0, 34, 70].map((a, i) => <path key={a} transform={`rotate(${a})`} d="M0 6C-26 -14 -28 -52 0 -64C28 -52 26 -14 0 6Z" fill={i % 2 ? '#fbeec0' : '#f6dfa0'} />)}<path d="M0 4C-12 -8 -10 -22 0 -26C10 -22 12 -8 0 4Z" fill="#b2426a" /><path d="M0 0V-34" stroke="#f2c230" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 6" /></g>
            <g style={dim('seed', 'boll')} transform="translate(486 168) rotate(14)"><path d="M0 14C-34 6 -36 -40 0 -66C36 -40 34 6 0 14Z" fill="#86ad62" /><path d="M0 12C-10 -10 -10 -40 0 -64C10 -40 10 -10 0 12" stroke="#5d8544" strokeWidth="2.4" fill="none" /><path d="M-32 -2C-28 14 -12 24 0 22C12 24 28 14 32 -2C20 6 10 8 0 8C-10 8 -20 6 -32 -2Z" fill="#4f7f5c" /></g>
            <g style={dim('seed', 'boll')} transform="translate(530 552) rotate(24) scale(.8)"><path d="M0 14C-34 6 -36 -40 0 -66C36 -40 34 6 0 14Z" fill="#86ad62" /><path d="M-32 -2C-28 14 -12 24 0 22C12 24 28 14 32 -2C20 6 10 8 0 8C-10 8 -20 6 -32 -2Z" fill="#4f7f5c" /></g>
          </g>
          <g style={dim('fibre')} fill="none" stroke="#f4f3ee" strokeLinecap="round">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => <path key={i} className="fibre" style={{ animationDelay: `${-i * 0.6}s` }} d={`M${590 + i * 4} ${330 + i * 5}C${690 + i * 7} ${360 + i * 12} ${640 - i * 12} ${470 + i * 6} ${700 + i * 2} ${560 + i * 3}S${760} ${660} 800 ${676 + i * 1.6}`} strokeWidth="1.8" opacity={0.55 + (i % 3) * 0.15} />)}
          </g>
        </svg>
      )}
    </CropScene>
  )
}
