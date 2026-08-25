"use client";

import { useId, useState } from "react";
import { Figure, Panel, PanelBar, SpecPanel } from "@/components/site/Panel";
import { SPEC_FAILSAFE } from "@/lib/specs";

/* ==========================================================================
   Asymmetric Hardware Fail-Safe Interlock (IEC 60204-1 Stop Category 0).

   Hardware Architecture from Playbook:
     - Sensor -> PC817 Optocoupler (galvanic isolation)
     - Hardware Logic: 74HC08 Quad 2-Input AND Gate
     - Motor Driver: TB6612FNG Dual H-Bridge Driver
     - Asymmetric Logic:
         * PWM_forward_out = PWM_forward_pi AND NOT Obstacle (via 74HC08)
         * PWM_reverse_out = PWM_reverse_pi (bypasses AND gate)

   This ensures sub-millisecond hardware cut-off for forward motion on obstacle
   while preserving software's ability to back away safely.
   ========================================================================== */

const LAST_DUTY = 0.62;

export function FailsafeSim() {
  const [crashed, setCrashed] = useState(false);
  const [obstacle, setObstacle] = useState(false);
  const [direction, setDirection] = useState<"forward" | "reverse">("forward");
  const hatchId = useId();

  // Forward PWM is gated by 74HC08; Reverse PWM bypasses the gate
  const rawPiPwm = crashed ? LAST_DUTY : LAST_DUTY;
  const enableLineHigh = !obstacle; // Active-high ENABLE from PC817 / gate
  
  // Asymmetric gate calculations
  const fwdGatedPwm = obstacle ? 0 : rawPiPwm;
  const revBypassedPwm = rawPiPwm;
  
  const effectivePwm = direction === "forward" ? fwdGatedPwm : revBypassedPwm;
  const motorRunning = direction === "forward" ? (enableLineHigh && fwdGatedPwm > 0) : (revBypassedPwm > 0);

  const verdict = crashed
    ? obstacle
      ? direction === "forward"
        ? {
            tone: "live" as const,
            head: "Forward drive cut by 74HC08 AND gate in hardware (< 20ns).",
            body: "The Pi process is dead and still outputting forward PWM. The PC817 optocoupler pulled the 74HC08 input LOW, de-energising the TB6612FNG forward channel in hardware without executing a single line of software.",
          }
        : {
            tone: "live" as const,
            head: "Reverse channel safely accessible for back-away recovery.",
            body: "Asymmetric safety: PWM_REV bypasses the 74HC08 obstacle gate. Even with an obstacle detected ahead, reverse motion remains electrically functional.",
          }
      : {
          tone: "stop" as const,
          head: "Process crashed with no obstacle: PWM peripheral holds state.",
          body: "A frozen Linux kernel holds PWM registers at duty 0.62. This demonstrates why the 74HC08 physical hardware gate is mandatory: add an obstacle to see hardware take over.",
        }
    : obstacle
      ? direction === "forward"
        ? {
            tone: "live" as const,
            head: "Forward drive cut at both software and hardware layers.",
            body: "Software coordination loop commanded 0.00 and 74HC08 physical gate locked LOW. Redundant double-protection in normal operation.",
          }
        : {
            tone: "live" as const,
            head: "Reversing away from obstacle (asymmetric bypass active).",
            body: "The robot safely backs away from the obstacle in front because the reverse channel is not inhibited by the forward ToF sensor.",
          }
      : {
          tone: "live" as const,
          head: "Nominal forward locomotion at 50 Hz loop frequency.",
          body: "The Pi coordination loop is driving at duty 0.62, PC817 optocoupler indicates zone clear, and 74HC08 passes PWM directly to TB6612FNG driver.",
        };

  return (
    <>
      <Figure
        className="reveal"
        caption={
          <>
            <strong>Asymmetric Hardware Safety:</strong> The 74HC08 AND gate evaluates <code>PWM_fwd_out = PWM_fwd_pi AND NOT Obstacle</code> in hardware. When an obstacle enters the 0.4m stopping zone, forward drive cuts in sub-millisecond time regardless of Pi CPU health, while reverse PWM bypasses the gate for safe recovery.
          </>
        }
      >
        <Panel>
          <PanelBar title="Hardware Interlock (74HC08 / TB6612FNG / PC817)">
            <span
              className="chip"
              data-state={obstacle ? "stop" : "live"}
              aria-live="polite"
            >
              <span className="led" aria-hidden="true" />
              74HC08 GATE {obstacle ? "LOW (CUT)" : "HIGH (PASS)"}
            </span>
            <span className="chip" data-state={motorRunning ? "live" : undefined}>
              TB6612 {motorRunning ? `${direction.toUpperCase()} ${effectivePwm.toFixed(2)}` : "DE-ENERGISED"}
            </span>
          </PanelBar>

          <div className="overflow-x-auto p-3">
            <svg
              viewBox="0 0 1060 410"
              className="h-auto w-full min-w-[860px]"
              role="img"
              aria-label={`Schematic of asymmetric 74HC08 failsafe path. Software path is ${crashed ? "in fault" : "running"}. Direction is ${direction}. Obstacle is ${obstacle ? "present" : "clear"}. Motor is ${motorRunning ? "running" : "stopped"}.`}
            >
              <defs>
                <pattern
                  id={hatchId}
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="6"
                    stroke="var(--stop)"
                    strokeWidth="2"
                  />
                </pattern>
              </defs>

              {/* lane labels */}
              <text
                x="340"
                y="28"
                fill="var(--text-dim)"
                style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, letterSpacing: "0.14em" }}
              >
                SOFTWARE PATH (RASPBERRY PI 4 / LINUX OS)
              </text>
              <text
                x="340"
                y="392"
                fill="var(--text-dim)"
                style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, letterSpacing: "0.14em" }}
              >
                HARDWARE INTERLOCK PATH (PC817 OPTOCOUPLER + 74HC08 QUAD AND GATE)
              </text>

              {/* obstacle */}
              {obstacle && (
                <g>
                  <rect
                    x="18"
                    y="176"
                    width="76"
                    height="52"
                    rx="3"
                    fill={`url(#${hatchId})`}
                    opacity="0.32"
                  />
                  <rect
                    x="18"
                    y="176"
                    width="76"
                    height="52"
                    rx="3"
                    fill="none"
                    stroke="var(--stop)"
                    strokeWidth="1.25"
                  />
                  <text
                    x="56"
                    y="167"
                    textAnchor="middle"
                    fill="var(--stop)"
                    style={{ fontFamily: "var(--font-mono)", fontSize: 9 }}
                  >
                    OBSTACLE &lt; 0.4m
                  </text>
                </g>
              )}

              {/* sensor cone */}
              {[10, 18, 26].map((r, i) => (
                <path
                  key={r}
                  d={`M 130 ${202 - r} A ${r} ${r} 0 0 0 130 ${202 + r}`}
                  fill="none"
                  stroke={obstacle ? "var(--stop)" : "var(--accent)"}
                  strokeWidth="1"
                  opacity={0.55 - i * 0.12}
                />
              ))}

              <Block x={132} y={171} w={110} h={62} title="TOF SENSOR" sub="DIST THRESHOLD" tone="ok" />

              {/* branch node */}
              <circle cx="270" cy="202" r="3.5" fill="var(--accent)" />
              <Wire d="M 242 202 H 270" live />

              {/* ---------------- software path ---------------- */}
              <Wire d="M 270 202 V 76 H 310" live={!crashed} dead={crashed} />
              <Block
                x={310}
                y={46}
                w={170}
                h={64}
                title={crashed ? "PI 4 (FROZEN / CRASH)" : "PI 4 (COORDINATION)"}
                sub={crashed ? "Kernel panic / loop wedged" : "50 Hz control loop"}
                tone={crashed ? "fault" : "ok"}
              />

              {/* Forward PWM wire -> 74HC08 input */}
              <Wire d="M 480 66 H 610 V 286 H 640" live={direction === "forward" && !crashed} dead={crashed} />
              <text
                x="545"
                y="58"
                fill={direction === "forward" ? "var(--accent)" : "var(--text-dim)"}
                style={{ fontFamily: "var(--font-mono)", fontSize: 8.5 }}
              >
                PWM_FWD (gated)
              </text>

              {/* Reverse PWM wire -> bypasses gate directly to TB6612 REV pin */}
              <Wire d="M 480 88 H 780 V 176 H 810" live={direction === "reverse"} dead={crashed} />
              <text
                x="575"
                y="102"
                fill={direction === "reverse" ? "var(--accent)" : "var(--text-dim)"}
                style={{ fontFamily: "var(--font-mono)", fontSize: 8.5 }}
              >
                PWM_REV (asymmetric bypass)
              </text>

              {/* ---------------- hardware path: PC817 + 74HC08 ---------------- */}
              <Wire d="M 270 202 V 328 H 310" live />
              
              {/* PC817 Optocoupler block */}
              <Block
                x={310}
                y={296}
                w={140}
                h={64}
                title="PC817 OPTO"
                sub="Galvanic isolation"
                tone="ok"
              />

              <Wire d="M 450 328 H 640" live={!obstacle} cut={obstacle} />
              <text
                x="545"
                y="320"
                fill={!obstacle ? "var(--accent)" : "var(--stop)"}
                style={{ fontFamily: "var(--font-mono)", fontSize: 8.5 }}
              >
                NOT Obstacle ({!obstacle ? "HIGH" : "LOW"})
              </text>

              {/* 74HC08 AND Gate */}
              <Block
                x={640}
                y={274}
                w={140}
                h={76}
                title="74HC08 AND"
                sub={obstacle ? "OUTPUT: LOW (CUT)" : "OUTPUT: PASS"}
                tone={obstacle ? "fault" : "ok"}
              />

              {/* 74HC08 output to TB6612 FWD pin */}
              <Wire
                d="M 780 312 H 795 V 232 H 810"
                live={direction === "forward" && !obstacle && fwdGatedPwm > 0}
                cut={obstacle}
              />

              {/* ---------------- TB6612FNG driver + motor ---------------- */}
              <Block
                x={810}
                y={150}
                w={140}
                h={116}
                title="TB6612FNG"
                sub={motorRunning ? `${direction.toUpperCase()} ENERGISED` : "H-BRIDGE OPEN"}
                tone={motorRunning ? "ok" : "held"}
              />
              <text
                x="818"
                y="174"
                fill="var(--text-dim)"
                style={{ fontFamily: "var(--font-mono)", fontSize: 8 }}
              >
                REV_IN
              </text>
              <text
                x="818"
                y="232"
                fill="var(--text-dim)"
                style={{ fontFamily: "var(--font-mono)", fontSize: 8 }}
              >
                FWD_IN
              </text>

              <Wire d="M 950 208 H 976" live={motorRunning} cut={!motorRunning} />

              <g>
                <circle
                  cx="1010"
                  cy="208"
                  r="34"
                  fill="var(--surface-2)"
                  stroke={motorRunning ? "var(--accent)" : "var(--text-dim)"}
                  strokeWidth="1.5"
                />
                <g
                  className={`shaft ${motorRunning ? "shaft--run" : ""}`}
                  style={{ transformBox: "view-box", transformOrigin: "1010px 208px" }}
                >
                  <line
                    x1="1010"
                    y1="208"
                    x2="1010"
                    y2="182"
                    stroke={motorRunning ? "var(--accent)" : "var(--text-dim)"}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="1010"
                    cy="208"
                    r="4"
                    fill={motorRunning ? "var(--accent)" : "var(--text-dim)"}
                  />
                </g>
                <text
                  x="1010"
                  y="262"
                  textAnchor="middle"
                  fill="var(--text)"
                  style={{ fontFamily: "var(--font-mono)", fontSize: 9.5 }}
                >
                  ROBOT MOTOR
                </text>
              </g>
            </svg>
          </div>

          {/* controls + verdict */}
          <div className="grid gap-3 border-t border-line p-3 lg:grid-cols-[320px_1fr]">
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                className="latch"
                data-tone="stop"
                aria-pressed={crashed}
                onClick={() => setCrashed((c) => !c)}
              >
                <span className="latch__slot" aria-hidden="true">
                  <span className="latch__throw" />
                </span>
                <span className="latch__text">Crash Pi coordination process</span>
              </button>

              <button
                type="button"
                className="latch"
                data-tone="stop"
                aria-pressed={obstacle}
                onClick={() => setObstacle((o) => !o)}
              >
                <span className="latch__slot" aria-hidden="true">
                  <span className="latch__throw" />
                </span>
                <span className="latch__text">Obstacle in stopping zone (&lt; 0.4m)</span>
              </button>

              {/* Asymmetric Direction Selector */}
              <div className="mt-1 flex items-center justify-between rounded-sm border border-line bg-surface-2 p-2">
                <span className="label text-micro">Drive Command:</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={`ctl text-micro ${direction === "forward" ? "ctl-primary" : ""}`}
                    style={{ padding: "3px 8px" }}
                    onClick={() => setDirection("forward")}
                  >
                    Forward (Gated)
                  </button>
                  <button
                    type="button"
                    className={`ctl text-micro ${direction === "reverse" ? "ctl-primary" : ""}`}
                    style={{ padding: "3px 8px" }}
                    onClick={() => setDirection("reverse")}
                  >
                    Reverse (Bypassed)
                  </button>
                </div>
              </div>

              <dl className="mt-2 grid grid-cols-3 gap-2">
                <Readout
                  term="Pi Software"
                  value={crashed ? "FROZEN" : "50 Hz OK"}
                  tone={crashed ? "stop" : "ok"}
                />
                <Readout
                  term="74HC08 Gate"
                  value={obstacle ? "CUT (LOW)" : "PASS (HIGH)"}
                  tone={obstacle ? "stop" : "ok"}
                />
                <Readout
                  term="TB6612 Output"
                  value={motorRunning ? `${direction.slice(0,3).toUpperCase()} ${effectivePwm.toFixed(2)}` : "0.00 STOP"}
                  tone={motorRunning ? "ok" : "stop"}
                />
              </dl>
            </div>

            <div
              className="rounded-sm border p-3.5"
              style={{
                borderColor:
                  verdict.tone === "stop" ? "var(--stop)" : "var(--accent-line)",
                background:
                  verdict.tone === "stop"
                    ? "var(--stop-wash)"
                    : "var(--accent-wash)",
              }}
            >
              <p
                className="text-h3"
                style={{
                  color:
                    verdict.tone === "stop" ? "var(--stop)" : "var(--accent)",
                  fontWeight: 500,
                }}
                aria-live="polite"
              >
                {verdict.head}
              </p>
              <p className="mt-1.5 max-w-[62ch] text-sm text-muted">
                {verdict.body}
              </p>
            </div>
          </div>
        </Panel>
      </Figure>

      <div className="reveal">
        <SpecPanel spec={SPEC_FAILSAFE} />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */

function Wire({
  d,
  live,
  dead,
  cut,
}: {
  d: string;
  live?: boolean;
  dead?: boolean;
  cut?: boolean;
}) {
  const stroke = cut ? "var(--stop)" : dead ? "var(--text-dim)" : "var(--accent)";
  return (
    <>
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        opacity={dead ? 0.34 : cut ? 0.6 : 0.4}
        className={dead || cut ? "wire-dead" : undefined}
      />
      {live && !dead && !cut && (
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
          className="wire-flow"
        />
      )}
    </>
  );
}

function Block({
  x,
  y,
  w,
  h,
  title,
  sub,
  tone,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub: string;
  tone: "ok" | "fault" | "held";
}) {
  const color =
    tone === "fault"
      ? "var(--stop)"
      : tone === "held"
        ? "var(--hold)"
        : "var(--accent)";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="6"
        fill="var(--surface)"
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray={tone === "fault" ? "4 4" : undefined}
      />
      <text
        x={x + w / 2}
        y={y + h / 2 - 4}
        textAnchor="middle"
        fill="var(--text)"
        style={{ fontFamily: "var(--font-mono)", fontSize: 10.5 }}
      >
        {title}
      </text>
      <text
        x={x + w / 2}
        y={y + h / 2 + 12}
        textAnchor="middle"
        fill={tone === "ok" ? "var(--text-dim)" : color}
        style={{ fontFamily: "var(--font-mono)", fontSize: 8 }}
      >
        {sub}
      </text>
    </g>
  );
}

function Readout({
  term,
  value,
  tone,
}: {
  term: string;
  value: string;
  tone: "ok" | "stop";
}) {
  return (
    <div className="rounded-sm border border-line bg-surface-2 px-2 py-1.5">
      <dt className="label text-micro">{term}</dt>
      <dd
        className="tok m-0 mt-0.5 text-micro"
        style={{ color: tone === "stop" ? "var(--stop)" : "var(--accent)" }}
      >
        {value}
      </dd>
    </div>
  );
}
