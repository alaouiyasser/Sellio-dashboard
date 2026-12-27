// Styles of the first-visit guide, sent with it (nothing of it weighs on the other pages).
// The yellow frame is the sister of the loading bar at the top of the dashboard (globals.css .nav-progress): a fine line,
// the same two glows, and a light that runs along it. Moves: transform and opacity; the dark, the frame and the arrow are one canvas (light.ts).

import { INK } from './light'

const OUT = 'cubic-bezier(.16,1,.3,1)'

export const CSS = `
.gt,.gt-ghosts{font-size:15px;color:var(--text)}
.gt button,.gt-ghosts button{font-family:inherit;cursor:pointer}
.gt [role=dialog]{outline:none}
.gt button:focus-visible{outline:2px solid #FFDE59;outline-offset:2px}
.gt-dim{position:fixed;inset:0;z-index:990;background:${INK};animation:gt-in .42s ease-out both}
.gt-veil{position:fixed;inset:0;z-index:990;background:#08061E;opacity:0;pointer-events:none}
.gt-wall{position:fixed;z-index:992};will-change:transform};transform-origin:0 0;transform:scale(0);will-change:transform}
.gt-shield{position:fixed;inset:0;z-index:992}

.gt-ring{position:fixed;pointer-events:none;visibility:hidden}
.gt-lines{position:fixed;left:0;top:0;z-index:991;pointer-events:none}

.gt-card{position:fixed;left:0;top:0;z-index:994;display:flex;flex-direction:column;width:min(372px,calc(100vw - 24px));box-sizing:border-box;border-radius:20px;overflow:hidden;background:var(--card);text-align:start;opacity:0;will-change:transform}
.gt-shade{position:fixed;left:0;top:0;z-index:990;width:min(372px,calc(100vw - 24px));height:280px;border-radius:20px;pointer-events:none;opacity:0;will-change:transform;box-shadow:0 26px 60px -6px rgba(4,2,22,.62),0 4px 14px rgba(4,2,22,.3)}
.gt-bubble:not([data-on=true]){visibility:hidden}
.gt-top{position:relative;flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px 13px}
.gt-count{font-size:12.5px;font-weight:700;color:var(--brand);font-variant-numeric:tabular-nums}
.gt-x{border:0;background:none;padding:8px;margin:-8px;font-size:12.5px;font-weight:600;color:var(--text-muted);text-decoration:underline;text-underline-offset:3px;text-decoration-color:color-mix(in srgb,currentColor 40%,transparent)}
.gt-bar{position:absolute;inset-inline:16px;bottom:0;height:3px;border-radius:9px;background:var(--border)}
.gt-bar span{position:relative;display:block;height:100%;border-radius:9px;transform-origin:0 50%;overflow:hidden;background:linear-gradient(90deg,#1800AD,#2A12D6 70%,#1800AD);box-shadow:0 0 6px rgba(24,0,173,.45);transition:transform .7s ${OUT}}
[dir="rtl"] .gt-bar span{transform-origin:100% 50%}
.gt-bar span::after{content:"";position:absolute;inset-block:0;left:0;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);animation:gt-run 2.4s linear infinite}
.gt-bubble[data-wait=true] .gt-bar span::after{animation-duration:.9s}
.gt-mid{flex:1;min-height:0;overflow:hidden;position:relative}
.gt-bubble[data-long=true] .gt-mid{overflow-y:auto}
.gt-text{position:relative;padding:12px 16px 2px}
.gt-said{position:absolute;top:12px;inset-inline:16px;animation:gt-out .16s ease-in both}
.gt-card h2,.gt-end h2{margin:0;font-size:17px;line-height:1.35;font-weight:800;overflow-wrap:anywhere}
.gt-card p{margin:6px 0 0;font-size:14.5px;line-height:1.5;color:var(--text)}
.gt-card ul{margin:7px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px;font-size:14px;line-height:1.4}
.gt-card li b{color:var(--brand);font-weight:700}
.gt-card .gt-note{font-size:13px;color:var(--text-muted)}
.gt-say h2,.gt-say p,.gt-say li{animation:gt-line .52s ${OUT} .1s both}
.gt-say p,.gt-say li{animation-delay:.16s}
.gt-say li:nth-child(2),.gt-say .gt-note{animation-delay:.21s}
.gt-say li:nth-child(3){animation-delay:.26s}
.gt-say li:nth-child(n+4){animation-delay:.31s}
.gt-actions{flex:none;display:flex;align-items:center;gap:8px;padding:12px 16px 16px;background:var(--card);position:relative}
.gt-next{flex:1;min-height:46px;padding:8px 14px;border:0;border-radius:13px;background:linear-gradient(180deg,#2A12D6,#1800AD);color:#fff;font-weight:750;font-size:15px;line-height:1.25;display:inline-flex;align-items:center;justify-content:center;gap:7px;box-shadow:0 6px 18px -6px rgba(24,0,173,.6),inset 0 1px 0 rgba(255,255,255,.18)}
.gt-ghost{flex:1;min-height:46px;padding:8px 10px;border:1px solid var(--border);border-radius:13px;background:transparent;color:var(--text);font-weight:650;font-size:14px;line-height:1.25}
.gt-back{width:46px;height:46px;flex-shrink:0;border:1px solid var(--border);border-radius:13px;background:transparent;color:var(--text);display:grid;place-items:center}
.gt-wait{position:fixed;z-index:994;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:10px;padding:14px 18px;border-radius:14px;background:var(--card);font-weight:600;white-space:nowrap;max-width:calc(100vw - 24px);animation:gt-in .3s ease-out both}

.gt-pill{position:fixed;z-index:96;bottom:calc(16px + env(safe-area-inset-bottom));inset-inline-start:calc(var(--sidenav-w) + 20px);display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:999px;background:linear-gradient(180deg,#2A12D6,#1800AD);color:#fff;box-shadow:0 10px 28px rgba(24,0,173,.34);font-size:14px;font-weight:650;animation:gt-pill .6s ${OUT} .12s both}
[dir="rtl"] .gt-pill{padding:8px 14px 8px 8px}
.gt-pill svg{flex-shrink:0;color:#FFDE59}
.gt-pill span{white-space:nowrap}
.gt-resume{height:36px;padding:0 15px;border:0;border-radius:999px;background:#FFDE59;color:#14141A;font-weight:750}
.gt-close{width:34px;height:36px;border:0;background:none;color:#fff;display:grid;place-items:center}
.gt-close svg{color:#fff}
@media (max-width:768px){.gt-pill{inset-inline-start:12px;max-width:calc(100vw - 84px);box-sizing:border-box;gap:8px;font-size:13px;padding-block:6px}.gt-pill>svg{display:none}.gt-pill span{overflow:hidden;text-overflow:ellipsis}.gt-pill[data-high=true]{bottom:calc(74px + env(safe-area-inset-bottom))}}

.gt-mark{position:fixed;z-index:50;border-radius:16px;pointer-events:none;box-shadow:0 0 0 1.25px rgba(255,205,40,.9),0 0 6px rgba(255,222,89,.75),0 0 16px rgba(255,222,89,.5);animation:gt-in .5s ease-out both}
.gt-mark canvas{position:absolute;left:-12px;top:-12px}
.gt-mark span{position:absolute;inset-inline-start:14px;top:-14px;padding:4px 11px;border-radius:999px;background:#FFDE59;color:#14141A;font-size:12.5px;font-weight:750;white-space:nowrap;box-shadow:0 3px 12px rgba(120,90,0,.22);animation:gt-line .6s ${OUT} .2s both}

.gt-end{position:fixed;z-index:995;inset:0;margin:auto;height:fit-content;width:min(400px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;box-sizing:border-box;padding:22px 20px 20px;border-radius:24px;background:var(--card);text-align:center;box-shadow:0 0 0 1px rgba(255,255,255,.1),0 40px 100px -10px rgba(6,3,30,.6);animation:gt-rise .85s ${OUT} both}
.gt-end h2{margin-top:10px;font-size:21px}
.gt-end p{margin:8px 0 0;font-size:15px;line-height:1.5;color:var(--text-muted)}
.gt-end .gt-nextstep{color:var(--text);font-weight:700}
.gt-end>h2,.gt-end>p,.gt-end>.gt-endactions{animation:gt-line .6s ${OUT} .42s both}
.gt-end>p{animation-delay:.5s}.gt-end>.gt-nextstep{animation-delay:.58s}.gt-end>.gt-endactions{animation-delay:.66s}
.gt-endactions{display:flex;flex-direction:column;gap:8px;margin-top:18px}
.gt-endactions button{flex:none}
.gt-trophy{position:relative;width:104px;height:104px;margin:0 auto;perspective:620px}
.gt-trophy>.g3{position:absolute;inset:0;animation:gt-trophy 1.35s ${OUT} .12s both,gt-idle 7s ease-in-out 1.5s infinite}
.gt-halo{position:absolute;inset:-46px;border-radius:50%;background:radial-gradient(closest-side,rgba(255,222,89,.5),rgba(255,222,89,.14) 55%,transparent);animation:gt-halo 1.6s ${OUT} .3s both}
.gt-mote{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:#FFD23F;animation:gt-mote 1.3s cubic-bezier(.1,.7,.3,1) .62s both}
.gt-mote:nth-of-type(2){--x:-74px;--y:-34px}.gt-mote:nth-of-type(3){--x:-52px;--y:-62px}.gt-mote:nth-of-type(4){--x:-14px;--y:-76px;background:#5B49F0}.gt-mote:nth-of-type(5){--x:26px;--y:-72px}
.gt-mote:nth-of-type(6){--x:60px;--y:-52px;background:#5B49F0}.gt-mote:nth-of-type(7){--x:80px;--y:-16px}.gt-mote:nth-of-type(8){--x:-82px;--y:8px;background:#5B49F0}.gt-mote:nth-of-type(9){--x:78px;--y:24px}
.gt-check{stroke-dasharray:1;animation:gt-draw .5s cubic-bezier(.5,0,.2,1) .8s both}

.g3,.l3,.l3-letters,.l3-gear,.l3-turn{transform-style:preserve-3d}
.g3{position:relative;width:100%;aspect-ratio:1}
.g3 svg,.l3-letters svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}
/* Drawn larger than shown (Logo3D FINE), so they stay sharp while the camera goes past them. */
.l3-gear .g3 svg,.l3-letters svg{transform-origin:0 0;will-change:transform}

.gw{position:fixed;inset:0;z-index:1000;display:flex;overflow:hidden auto;background:radial-gradient(130% 80% at 50% 12%,#2C10D2 0%,#1800AD 44%,#0C0058 100%);color:#fff;outline:none;animation:gt-in .4s ease-out both}
.gw[data-leaving=true]{pointer-events:none;overflow:hidden}
.gw-beam{position:absolute;left:50%;top:-18%;width:min(170vw,1300px);height:88%;transform:translateX(-50%);pointer-events:none;background:radial-gradient(closest-side,rgba(140,122,255,.55),rgba(140,122,255,.16) 52%,transparent);animation:gw-beam 2.2s ${OUT} both}
.gw-space{position:absolute;inset:0;overflow:hidden;perspective:900px;pointer-events:none}
.gw-space .gw-world{position:absolute;inset:0;transform-style:preserve-3d;animation:gw-drift 2.6s ${OUT} both}
.gw-space i{position:absolute}
.gw-space b{display:block;width:100%;height:100%;border-radius:50%;opacity:.5;animation:gw-dust 9s ease-in-out infinite}
.gw-in{position:relative;margin:auto;width:100%;max-width:440px;box-sizing:border-box;padding:28px 22px calc(24px + env(safe-area-inset-bottom));text-align:center;display:flex;flex-direction:column;align-items:center}
.gw-scene{perspective:900px;width:min(64vw,264px)}
.gw-scene .gw-world,.gw-sway{transform-style:preserve-3d}
.gw-sway{animation:gw-sway 9s ease-in-out 1.5s infinite}
.l3{position:relative;width:100%;aspect-ratio:736/258;animation:gw-arrive 1.35s ${OUT} both}
.l3-letters{position:absolute;inset:0}
.l3-letters svg{animation:gt-in .5s ease-out both}
.l3-gear{position:absolute;aspect-ratio:1;animation:gw-land 1.15s cubic-bezier(.22,.9,.24,1) .3s both}
.l3-gear .g3 svg{animation:gt-in .3s ease-out .3s both}
.l3-turn{animation:gw-turn 18s linear 1.4s infinite}
.l3-flash{position:absolute;inset:-190%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,236,150,.85),rgba(255,222,89,.24) 40%,transparent);animation:gw-flash 1.1s ease-out 1.05s both}
.l3-glint{transform:skewX(-18deg);animation:gw-glint 1.15s cubic-bezier(.45,0,.2,1) 1.2s both}
.gw-words{width:100%;display:flex;flex-direction:column;align-items:center;perspective:800px;transition:opacity .2s ease-in,transform .3s ease-in}
.gw[data-leaving=true] .gw-words{opacity:0;transform:translateY(26px) scale(.96)}
.gw-r{animation:gw-rise .85s ${OUT} both}
.gw-hello{margin:32px 0 0;font-size:clamp(25px,7.4vw,34px);line-height:1.22;font-weight:800;letter-spacing:-.01em;overflow-wrap:anywhere}
.gw-hello span{display:inline-block;max-width:100%;white-space:pre-wrap;transform-origin:50% 100%}
.gw-name{color:#FFDE59}
[dir="rtl"] .gw-hello{letter-spacing:0;line-height:1.4}
.gw-shop{margin:14px 0 0;font-size:16.5px;font-weight:650;line-height:1.5}
.gw-shop,.gw-body{text-wrap:balance}
.gw-body{margin:8px 0 0;font-size:15px;line-height:1.6;color:rgba(255,255,255,.84)}
.gw-actions{width:100%;margin-top:26px;display:flex;flex-direction:column;gap:6px}
.gw-start{height:54px;border:0;border-radius:15px;background:linear-gradient(180deg,#FFE87F,#FFDE59 45%,#F9D23C);color:#14141A;font:inherit;font-size:16.5px;font-weight:800;cursor:pointer;box-shadow:0 14px 36px -8px rgba(0,0,0,.45),0 0 34px -6px rgba(255,222,89,.4),inset 0 1px 0 rgba(255,255,255,.6)}
.gw-skip{height:44px;border:0;background:none;color:rgba(255,255,255,.86);font:inherit;font-size:14.5px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(255,255,255,.4)}
.gw button:focus-visible{outline:2px solid #fff;outline-offset:3px}
.gw-lang{width:210px;margin-top:14px}
.gw-lang [role=radiogroup]{background:rgba(255,255,255,.13)!important}
.gw-lang [aria-checked=false]{color:rgba(255,255,255,.86)!important}
.gw-lang [aria-checked=true]{background:#fff!important;color:#1800AD!important}
@media (max-height:620px){.gw-in{padding-top:18px}.gw-hello{margin-top:18px}.gw-actions{margin-top:16px}.gw-scene{width:176px}}
@media (max-height:430px){.gt-card,.gt-shade{width:min(330px,calc(100vw - 24px))}.gt-top{padding:9px 14px 9px}.gt-text{padding:8px 14px 0}.gt-said{top:8px;inset-inline:14px}.gt-card p{font-size:13.5px;line-height:1.4}.gt-actions{padding:8px 14px 12px}
  .gw-in{max-width:640px;padding:8px 20px}.gw-scene{width:112px}.gw-hello{margin-top:6px;font-size:23px}.gw-shop{margin-top:5px;font-size:15px}.gw-body{margin-top:2px;font-size:13.5px}.gw-actions{margin-top:9px;flex-direction:row;justify-content:center;gap:14px}.gw-start{height:46px;padding:0 28px}.gw-lang{margin-top:7px}.gt-trophy{width:64px;height:64px}}
@media print{.gt,.gt-ghosts{display:none}}

@keyframes gt-in{from{opacity:0}to{opacity:1}}
@keyframes gt-out{from{opacity:1}to{opacity:0;transform:translateY(-8px)}}
@keyframes gt-line{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes gt-rise{from{opacity:0;transform:perspective(900px) translateY(70px) rotateX(-16deg) scale(.88)}to{opacity:1;transform:perspective(900px)}}
@keyframes gt-pill{from{opacity:0;transform:translateY(22px) scale(.94)}to{opacity:1;transform:none}}
@keyframes gt-run{from{transform:translateX(-110%)}to{transform:translateX(260%)}}
@keyframes gt-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes gt-trophy{from{transform:translateZ(-700px) rotateY(-230deg) rotateZ(-70deg)}to{transform:none}}
@keyframes gt-idle{0%,100%{transform:none}30%{transform:rotateY(16deg) rotateX(5deg)}70%{transform:rotateY(-16deg) rotateX(-4deg)}}
@keyframes gt-halo{from{opacity:0;transform:scale(.3)}45%{opacity:1}to{opacity:.55;transform:none}}
@keyframes gt-mote{from{opacity:0;transform:scale(.4)}25%{opacity:1}to{opacity:0;transform:translate(var(--x),var(--y)) scale(.8)}}
@keyframes gw-beam{from{opacity:0;transform:translateX(-50%) scale(.5)}to{opacity:1;transform:translateX(-50%)}}
@keyframes gw-drift{from{transform:translateZ(-420px)}to{transform:none}}
@keyframes gw-dust{0%,100%{transform:translateY(0);opacity:.22}50%{transform:translateY(-22px);opacity:.62}}
@keyframes gw-arrive{from{transform:translateZ(-1500px) translateY(60px) rotateX(34deg) rotateY(-46deg)}to{transform:none}}
@keyframes gw-sway{0%,100%{transform:none}25%{transform:rotateY(9deg) rotateX(-4deg)}75%{transform:rotateY(-9deg) rotateX(4deg)}}
@keyframes gw-land{from{transform:translateZ(620px) translateY(-60px) rotateY(200deg) rotateZ(-160deg)}to{transform:none}}
@keyframes gw-turn{to{transform:rotate(360deg)}}
@keyframes gw-flash{0%{opacity:0;transform:scale(.2)}22%{opacity:1}100%{opacity:0;transform:scale(1.15)}}
@keyframes gw-glint{to{transform:translateX(1130px) skewX(-18deg)}}
@keyframes gw-rise{from{opacity:0;transform:translateY(26px) rotateX(-38deg);filter:blur(5px)}to{opacity:1;transform:none;filter:blur(0)}}
@media (prefers-reduced-motion:reduce){.gt *,.gt *::before,.gt *::after{animation:none!important;transition:none!important}.gt-mote,.l3-flash{display:none}.gt-card,.gt-dim,.gt-end,.gw{animation:gt-in .2s ease-out!important}}
`
