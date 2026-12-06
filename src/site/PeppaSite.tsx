import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { FINDS, QUEST, SAMPLE_CHILD, TOYBOX, findById, type FindId, type ObjectId } from './data';
import { PARTS, finds, stage, useFound, useStage, type PartId, type SceneId, type ScreenMode } from './store';
import { photoUrl } from './screen';
import {
  playBubbleTap,
  playDiscoveryChime,
  playProtectiveAlarm,
  playShutterSound,
  setMuted,
  speakLines,
  stopSpeaking,
} from '../utils/soundAndSpeech';

const Stage = lazy(() => import('./Stage'));

/* ------------------------------------------------------------------ */
/* Small pieces                                                         */
/* ------------------------------------------------------------------ */

function Btn({
  children,
  tone = 'paper',
  size = 'md',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'paper' | 'orange' | 'blue' | 'red' | 'yellow' | 'green' | 'sky'; size?: 'md' | 'lg' }) {
  return (
    <button type="button" {...rest} className={`pbtn pbtn-${tone} pbtn-${size} ${rest.className ?? ''}`}>
      <span className="face">{children}</span>
    </button>
  );
}

function LinkBtn({ href, children, tone = 'paper' }: { href: string; children: ReactNode; tone?: 'paper' | 'orange' | 'green' }) {
  return (
    <a href={href} className={`pbtn pbtn-${tone} pbtn-md`}>
      <span className="face">{children}</span>
    </a>
  );
}

function Scene({ id, scene, children, className = '' }: { id?: string; scene: SceneId; children: ReactNode; className?: string }) {
  return (
    <section id={id} data-scene={scene} className={`scene ${className}`}>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Peppa's behaviour: one snap, followed all the way through             */
/* ------------------------------------------------------------------ */

function useSnapper(setCaption: (c: string) => void, onCareful: () => void) {
  const timers = useRef<number[]>([]);
  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => clear, []);

  /* Press the orange button: flash, think, then the result screen with Take Again / Keep it. */
  const snap = useCallback(
    (what?: ObjectId) => {
      clear();
      stopSpeaking();
      const sel = what ?? stage.get().selected;
      stage.set({ selected: sel, snapAt: performance.now(), screen: 'nice', screenFind: null });
      playShutterSound();
      setCaption('Click! Nice photo.');

      if (sel === 'knife') {
        later(650, () => {
          stage.set({ screen: 'careful', phone: 'danger', phoneAt: performance.now() });
          playProtectiveAlarm();
          setCaption("Let's ask a grown-up. The picture is blocked, so it isn't shown or saved.");
          speakLines([{ text: "Hmm. Let's ask a grown-up.", lang: 'en' }]);
          onCareful();
        });
        later(5200, () => {
          if (stage.get().screen === 'careful') stage.set({ screen: 'eyes' });
        });
        return;
      }

      const rec = findById(sel)!;
      later(600, () => {
        stage.set({ screen: 'thinking', screenFind: rec.id });
        setCaption('Hmm, let me look…');
      });
      later(1700, () => {
        stage.set({ screen: 'name', screenFind: rec.id });
        playDiscoveryChime();
        setCaption(`It's a ${rec.en.toLowerCase()}! Keep it, or take it again?`);
        speakLines([{ text: `It's a ${rec.en.toLowerCase()}!`, lang: 'en' }]);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  /* Keep it: the find goes to My finds, Peppa teaches the words, then it's the child's turn. */
  const keep = useCallback(() => {
    const st = stage.get();
    const rec = findById(st.screenFind);
    if (!rec || st.screen !== 'name') return;
    clear();
    stopSpeaking();
    finds.add(rec.id);
    playBubbleTap();
    stage.set({ screen: 'lesson', screenFind: rec.id });
    setCaption(`Saved to My finds. ${rec.line} In Malay, ${rec.ms}. In Mandarin, ${rec.zh} (${rec.pinyin}).`);
    let turnShown = false;
    const showTurn = () => {
      if (turnShown || stage.get().screenFind !== rec.id || stage.get().screen !== 'lesson') return;
      turnShown = true;
      stage.set({ screen: 'turn', screenFind: rec.id });
      setCaption(`Your turn! Say \u201c${rec.en.toLowerCase()}\u201d. On the device, Peppa listens and asks again until your child gets it.`);
      speakLines([{ text: `Your turn! Say ${rec.en.toLowerCase()}.`, lang: 'en' }]);
    };
    speakLines(
      [
        { text: rec.fact, lang: 'en' },
        { text: 'In Malay,', lang: 'en' },
        { text: rec.ms, lang: 'ms' },
        { text: 'In Mandarin,', lang: 'en' },
        { text: rec.zh, lang: 'zh' },
      ],
      () => later(900, showTurn),
    );
    later(6500, showTurn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const again = useCallback(() => {
    clear();
    stopSpeaking();
    stage.set({ screen: 'eyes', screenFind: null });
    setCaption('Okay! Point Peppa and press Snap again.');
    playBubbleTap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { snap, keep, again };
}

/* ------------------------------------------------------------------ */
/* Hold for SOS                                                         */
/* ------------------------------------------------------------------ */

function HoldSos({ onFire }: { onFire: () => void }) {
  const [progress, setProgress] = useState(0);
  const raf = useRef(0);
  const start = useRef(0);
  const fired = useRef(false);

  const begin = () => {
    if (raf.current) return;
    fired.current = false;
    start.current = performance.now();
    const tick = () => {
      const p = Math.min(1, (performance.now() - start.current) / 3000);
      setProgress(p);
      if (p >= 1 && !fired.current) {
        fired.current = true;
        onFire();
      }
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else raf.current = 0;
    };
    raf.current = requestAnimationFrame(tick);
  };
  const end = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setProgress(0);
  };

  return (
    <button
      type="button"
      className="pbtn pbtn-paper pbtn-md hold"
      style={{ ['--p' as string]: progress }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        begin();
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') end();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="face">
        <span className="hold-fill" aria-hidden="true" />
        <span className="hold-label">Hold for SOS (3 seconds)</span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* My finds: shelf + detail                                             */
/* ------------------------------------------------------------------ */

function FindDetail({ id, onClose, onFindIt }: { id: FindId; onClose: () => void; onFindIt: (id: FindId) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const found = useFound();
  const rec = findById(id)!;
  const have = found.includes(id);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const replay = () => {
    playBubbleTap();
    speakLines([
      { text: `It's a ${rec.en.toLowerCase()}! ${rec.line}`, lang: 'en' },
      { text: `Say it with me. ${rec.en}!`, lang: 'en' },
      { text: rec.ms, lang: 'ms' },
      { text: rec.zh, lang: 'zh' },
    ]);
  };

  return (
    <dialog
      ref={ref}
      className="detail"
      aria-labelledby="detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="detail-photo">
        <img src={photoUrl(rec.id, 480)} alt={`Peppa's picture of a ${rec.en.toLowerCase()}`} className={have ? '' : 'locked'} />
      </div>
      <div className="detail-body">
        <h2 id="detail-title">{have ? rec.en : 'Not found yet'}</h2>
        {have ? (
          <>
            <p className="detail-line">{rec.line}</p>
            <dl className="words">
              <div>
                <dt>English</dt>
                <dd>{rec.en}</dd>
              </div>
              <div>
                <dt>Bahasa Melayu</dt>
                <dd>{rec.ms}</dd>
              </div>
              <div>
                <dt>中文</dt>
                <dd>
                  {rec.zh} <span className="pinyin">{rec.pinyin}</span>
                </dd>
              </div>
            </dl>
            <div className="row">
              <Btn tone="blue" onClick={replay}>
                Hear it again
              </Btn>
              <Btn onClick={onClose}>Back to my finds</Btn>
            </div>
          </>
        ) : (
          <>
            <p className="detail-line">This one is still in the toybox. Snap it to keep it here.</p>
            <div className="row">
              <Btn tone="orange" onClick={() => onFindIt(id)}>
                Find it in the toybox
              </Btn>
              <Btn onClick={onClose}>Back to my finds</Btn>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

const PART_INFO: { id: PartId; name: string; does: string; spec: string }[] = [
  { id: 'screen', name: 'Touch screen', does: "Peppa's face. Big enough for a picture, a word and one thing to tap.", spec: '2.16″ AMOLED, 480×480, CO5300 driver, CST9220 touch' },
  {
    id: 'shutter',
    name: 'Orange button',
    does: "One button on top to snap, and little thumbs can't miss it. In our demo setup, holding it for 3 seconds sends an SOS.",
    spec: 'Function button on the top edge, beside the speaker slots',
  },
  {
    id: 'camera',
    name: 'Camera',
    does: 'Peppa sees. The lens flips round on a hinge, so it looks at the world while your child looks at the screen.',
    spec: 'Camera module in the left slot: OV3640 3.2 MP (V1.2) or SC101IOT 1 MP (V1.4), manual focus ring',
  },
  { id: 'chip', name: 'Chip', does: 'Peppa thinks, and asks for help over Wi-Fi. About 2 to 3 seconds from snap to answer.', spec: 'ESP32-S31, dual-core RISC-V at 320 MHz, Wi-Fi 6, Bluetooth 5.4' },
  { id: 'memory', name: 'Memory', does: 'Peppa remembers. Room for about 1,500 finds, each with its voice.', spec: '16 MB PSRAM, 16 MB NOR flash, 1 Gbit (128 MB) NAND' },
  { id: 'audio', name: 'Mic and speaker', does: "Peppa talks, and listens when it's your child's turn to say the word.", spec: 'ES8311 codec, NS4150B 3 W amplifier, speaker, microphone' },
  { id: 'battery', name: 'Battery', does: "The prototype's battery is small, so a bigger battery module is next on our list.", spec: 'Prototype: a small 3.7 V Li-ion pouch. Bigger module planned' },
];

/** What the device shows when a scene arrives. Mid-flow screens stay put in their own scene. */
const SNAP_FLOW: ScreenMode[] = ['nice', 'thinking', 'name', 'lesson', 'turn'];
const CAREFUL_FLOW: ScreenMode[] = ['careful', 'sos', 'calling'];
function screenFor(scene: SceneId, now: ScreenMode): ScreenMode {
  if (scene === 'snap') return SNAP_FLOW.includes(now) ? now : 'eyes';
  if (scene === 'careful') return CAREFUL_FLOW.includes(now) ? now : 'eyes';
  if (scene === 'finds') return 'grid';
  if (scene === 'quest') return 'quest';
  if (scene === 'today') return 'menu';
  if (scene === 'film') return 'eyes';
  return 'eyes';
}

function parseHash(): { section: string; find: FindId | null; part: PartId | null } {
  const h = decodeURIComponent(window.location.hash.replace(/^#/, ''));
  const m = h.match(/^finds\/(\w+)$/);
  if (m && findById(m[1])) return { section: 'finds', find: m[1] as FindId, part: null };
  const p = h.match(/^inside\/(\w+)$/);
  if (p && (PARTS as readonly string[]).includes(p[1])) return { section: 'inside', find: null, part: p[1] as PartId };
  return { section: h, find: null, part: null };
}

export function PeppaSite() {
  const scene = useStage((s) => s.scene);
  const selected = useStage((s) => s.selected);
  const part = useStage((s) => s.part);
  const turn = useStage((s) => s.turn);
  const flipped = useStage((s) => s.flip);
  const partInfo = PART_INFO.find((p) => p.id === part)!;
  const showingBack = Math.cos(turn) < -0.01; // the back faces the visitor
  const found = useFound();
  const [soundOn, setSoundOn] = useState(true);
  const [caption, setCaption] = useState('Pick something, then press Snap.');
  const [carefulCaption, setCarefulCaption] = useState('');
  const [hadCareful, setHadCareful] = useState(false);
  const [openFind, setOpenFind] = useState<FindId | null>(() => (typeof window === 'undefined' ? null : parseHash().find));
  const openedHere = useRef(false);
  const lastCard = useRef<FindId | null>(null);

  const { snap, keep, again } = useSnapper(setCaption, () => setHadCareful(true));
  const screen = useStage((s) => s.screen);

  /* which scene is on stage: the section crossing the reading line */
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const mobile = window.innerWidth < 900;
      const line = mobile ? window.innerHeight * 0.66 : window.innerHeight * 0.5;
      const els = document.querySelectorAll<HTMLElement>('[data-scene]');
      let current = 'hello' as SceneId;
      els.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top <= line) current = el.dataset.scene as SceneId;
      });
      if (current !== stage.get().scene) {
        stage.set({ scene: current, screen: screenFor(current, stage.get().screen) });
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  /* Peppa watches the pointer */
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      stage.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  /* reduced motion follows the system setting live */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => stage.set({ reducedMotion: mq.matches });
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  /* addresses: #snap, #finds, #finds/cat … */
  useEffect(() => {
    const first = parseHash();
    if (first.part) stage.set({ part: first.part });
    if (first.section) {
      requestAnimationFrame(() => document.getElementById(first.section)?.scrollIntoView());
    }
    const onHash = () => {
      const { find, part: p } = parseHash();
      setOpenFind(find);
      if (p) stage.set({ part: p });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const closeFind = () => {
    const id = openFind;
    if (openedHere.current) {
      openedHere.current = false;
      history.back();
    } else {
      history.replaceState(null, '', '#finds');
      setOpenFind(null);
    }
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-card="${id ?? lastCard.current}"]`)?.focus();
    });
  };

  const findIt = (id: FindId) => {
    stage.set({ selected: id });
    openedHere.current = false;
    history.replaceState(null, '', '#snap');
    setOpenFind(null);
    requestAnimationFrame(() => {
      document.getElementById('snap')?.scrollIntoView({ behavior: stage.get().reducedMotion ? 'auto' : 'smooth' });
      document.getElementById('snap-btn')?.focus({ preventScroll: true });
    });
  };

  const turnBy = (r: number) => {
    stage.set({ turn: stage.get().turn + r });
    playBubbleTap();
  };
  const flip = () => turnBy(Math.PI);
  const toggleFlip = () => {
    stage.set({ flip: !stage.get().flip });
    playBubbleTap();
  };
  const stepPart = (d: number) => {
    const i = PARTS.indexOf(stage.get().part);
    const next = PARTS[(i + d + PARTS.length) % PARTS.length];
    stage.set({ part: next });
    history.replaceState(null, '', `#inside/${next}`);
    playBubbleTap();
  };

  const ping = () => {
    stage.set({ screen: 'calling', phone: 'ping', phoneAt: performance.now() });
    playBubbleTap();
    setCarefulCaption(`The grown-up tapped Ping my child. Peppa rings and shows: Mum is calling you!`);
    speakLines([{ text: 'Mum is calling you!', lang: 'en' }]);
  };
  const imSafe = () => {
    stage.set({ screen: 'eyes', phone: 'safe', phoneAt: performance.now() });
    playDiscoveryChime();
    setCarefulCaption(`${SAMPLE_CHILD} tapped I'm Safe. The grown-up's phone shows it.`);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setMuted(!next);
    if (next) playBubbleTap();
  };

  const fireSos = () => {
    stage.set({ screen: 'sos', phone: 'sos', phoneAt: performance.now() });
    playProtectiveAlarm();
    setCarefulCaption("SOS sent. Peppa says: I'm calling your grown-up!");
    speakLines([{ text: "I'm calling your grown-up!", lang: 'en' }]);
    window.setTimeout(() => {
      if (stage.get().screen === 'sos') stage.set({ screen: 'eyes' });
    }, 6000);
  };

  const questDone = QUEST.filter((id) => found.includes(id)).length;

  return (
    <div className={`site scene-${scene}`}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="topbar">
        <a href="#hello" className="brand" aria-label="Peppa, back to the start">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          Peppa
        </a>
        <nav aria-label="Sections">
          <a href="#snap" className="navlink">
            Try it
          </a>
          <a href="#today" className="navlink">
            Prototype
          </a>
          <a href="#film" className="navlink">
            Film
          </a>
          <a href="#inside" className="navlink">
            Inside
          </a>
        </nav>
        <button type="button" className="pbtn pbtn-paper pbtn-sm" aria-pressed={soundOn} onClick={toggleSound}>
          <span className="face">{soundOn ? 'Sound on' : 'Sound off'}</span>
        </button>
      </header>

      <div className="stage" aria-hidden="true">
        <Suspense fallback={<div className="stage-wait" />}>
          <Stage />
        </Suspense>
      </div>

      <main id="main" className="column">
        <Scene id="hello" scene="hello" className="hero">
          <h1>
            Kids ask <q>what&rsquo;s that?</q> all day long.
            <br />
            Now something answers.
          </h1>
          <p className="lede">
            Peppa is a soft little camera for ages 3 to 6. Point it at anything and Peppa tells your child what it is, in
            English, Malay and Mandarin.
          </p>
          <div className="row">
            <LinkBtn href="#snap" tone="orange">
              Take a picture
            </LinkBtn>
            <LinkBtn href="#film">Watch the film</LinkBtn>
          </div>
          <p className="note">This is the plush Peppa we&rsquo;re making. The working prototype is further down.</p>
        </Scene>

        <Scene id="problem" scene="problem" className="beat">
          <h2>Every screen in your kid&rsquo;s life wants to be looked at.</h2>
          <p className="lede">
            Peppa wants your kid to look up. Its camera faces the world. Its screen shows what they found, then what it&rsquo;s
            called. Nothing to scroll.
          </p>
        </Scene>

        <div id="meet">
          <Scene scene="camera" className="beat">
            <p className="kicker">So we made three things.</p>
            <h2>A camera that knows what it sees.</h2>
          </Scene>
          <Scene scene="teacher" className="beat">
            <h2>A teacher that speaks three languages.</h2>
            <p className="lede">Bottle. Botol. 瓶子.</p>
          </Scene>
          <Scene scene="guardian" className="beat">
            <h2>A guardian that calls home.</h2>
          </Scene>
          <Scene scene="one" className="beat">
            <h2>
              Camera. Teacher. Guardian.
              <br />
              Not three things. One friend.
            </h2>
            <p className="lede">
              A screen for a face, a camera that looks wherever your child points, and one big orange button for little
              thumbs.
            </p>
          </Scene>
        </div>

        <Scene id="snap" scene="snap" className="play">
          <h2>Try it. Pick something from the toybox.</h2>
          <fieldset className="toybox">
            <legend>Point Peppa at</legend>
            {TOYBOX.map((t) => (
              <label key={t.id} className={`toy ${selected === t.id ? 'is-on' : ''}`}>
                <input
                  type="radio"
                  name="toy"
                  value={t.id}
                  checked={selected === t.id}
                  onChange={() => {
                    stage.set({ selected: t.id, screen: 'eyes' });
                    playBubbleTap();
                  }}
                />
                <img src={photoUrl(t.id, 96)} alt="" width={40} height={40} />
                <span>{t.label}</span>
              </label>
            ))}
          </fieldset>
          <Btn id="snap-btn" tone="orange" size="lg" onClick={() => snap()}>
            Snap
          </Btn>
          {scene === 'snap' && screen === 'name' && (
            <div className="row choice" role="group" aria-label="Keep this picture?">
              <Btn tone="sky" onClick={again}>
                Take again
              </Btn>
              <Btn tone="green" id="keep-btn" onClick={keep}>
                Keep it
              </Btn>
            </div>
          )}
          <p className="speech" aria-live="polite">
            <span className="speech-who">Peppa</span> {caption}
          </p>
          <p className="note">
            That&rsquo;s the real prototype on stage. On it, the answer takes about 2 to 3 seconds over a phone hotspot.
          </p>
        </Scene>

        <Scene id="finds" scene="finds" className="play">
          <h2>Every snap lands in My finds.</h2>
          <p className="lede">Tap one and Peppa says it again, any time, even with no internet.</p>
          <ul className="shelf">
            {FINDS.map((f) => {
              const have = found.includes(f.id);
              return (
                <li key={f.id}>
                  <a
                    href={`#finds/${f.id}`}
                    data-card={f.id}
                    className={`card ${have ? '' : 'is-empty'}`}
                    onClick={() => {
                      openedHere.current = true;
                      lastCard.current = f.id;
                    }}
                  >
                    <img src={photoUrl(f.id, 192)} alt="" />
                    <span className="card-name">{have ? f.en : 'Not found yet'}</span>
                    {have && <span className="card-ms">{f.ms}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
          {found.length > 0 && (
            <Btn
              onClick={() => {
                finds.clear();
                playBubbleTap();
              }}
            >
              Empty my finds
            </Btn>
          )}
        </Scene>

        <Scene id="careful" scene="careful" className="play">
          <h2>Some things aren&rsquo;t for snapping.</h2>
          <p className="lede">
            Point Peppa at a knife and the picture is blocked. It isn&rsquo;t shown or saved. Peppa says{' '}
            <q>let&rsquo;s ask a grown-up</q>, and the grown-up&rsquo;s phone asks them to check in.
          </p>
          <div className="row">
            <Btn
              tone="orange"
              onClick={() => {
                snap('knife');
              }}
            >
              Snap the knife
            </Btn>
            <HoldSos onFire={fireSos} />
            {screen === 'calling' ? (
              <Btn tone="green" onClick={imSafe}>
                I&rsquo;m Safe
              </Btn>
            ) : (
              <Btn tone="sky" onClick={ping}>
                Ping my child
              </Btn>
            )}
          </div>
          <p className="speech" aria-live="polite">
            {carefulCaption ||
              (hadCareful
                ? "The grown-up's phone says: Please check in. A picture was blocked. The picture is not shown or saved."
                : 'In our demo setup, holding the orange button for three seconds sends an SOS. No photo needed.')}
          </p>
          <p className="note">The child, the place and everything on the phone are sample data.</p>
        </Scene>

        <Scene id="quest" scene="quest" className="play">
          <h2>A new quest every day.</h2>
          <p className="lede">
            Today&rsquo;s quest: take 3 pictures. Peppa ticks each one off, and the grown-up&rsquo;s phone shows how
            it&rsquo;s going.
          </p>
          <ul className="quest" aria-label="Today's quest">
            {QUEST.map((id) => {
              const rec = findById(id)!;
              const done = found.includes(id);
              return (
                <li key={id} className={done ? 'is-done' : ''}>
                  <img src={photoUrl(id, 160)} alt="" />
                  <span className="quest-name">{rec.en}</span>
                  <span className="quest-state">{done ? 'Done' : 'Find me'}</span>
                </li>
              );
            })}
          </ul>
          <div className="quest-progress">
            <progress max={3} value={questDone} aria-label="Quest progress" />
            <span>{questDone} of 3 found</span>
          </div>
          {questDone < 3 ? (
            <LinkBtn href="#snap" tone="green">
              Go find it
            </LinkBtn>
          ) : (
            <p className="speech">Quest done! Tomorrow: Home items.</p>
          )}
        </Scene>

        <Scene id="today" scene="today" className="play">
          <p className="kicker">Now, the real thing.</p>
          <h2>This is Peppa today.</h2>
          <p className="lede">
            An ESP-Mosaico with its flip camera module in the left slot. It isn&rsquo;t soft yet. It works: snapping,
            naming in three languages, <q>Your turn</q> and My finds all run on it.
          </p>
          <div className="row" role="group" aria-label="Turn the prototype">
            <Btn onClick={() => turnBy(-Math.PI / 4)}>Turn left</Btn>
            <Btn onClick={() => turnBy(Math.PI / 4)}>Turn right</Btn>
            <Btn tone="yellow" aria-pressed={showingBack} onClick={flip}>
              {showingBack ? 'Show the front' : 'Show the back'}
            </Btn>
            <Btn tone="sky" aria-pressed={flipped} onClick={toggleFlip}>
              Flip the camera
            </Btn>
          </div>
          <p className="speech" aria-live="polite">
            {flipped
              ? 'Flipped: the camera swings round on its hinge, so the lens faces the world while your child watches the screen.'
              : showingBack
                ? 'The back: four screws, the test pads, and the camera’s two flash lights.'
                : 'The front: the camera’s orange focus ring on the left, the touch screen, and the orange button on top.'}
          </p>
        </Scene>

        <Scene id="film" scene="film" className="play film">
          <h2>Watch it work.</h2>
          <p className="lede">47 seconds with the prototype as it is today.</p>
          <div className="film-frame">
            <video
              controls
              playsInline
              preload="metadata"
              poster={`${import.meta.env.BASE_URL}video/peppa-demo-poster.jpg`}
              aria-label="Peppa demo film: the prototype snaps things, names them and asks the child to say the word"
            >
              <source src={`${import.meta.env.BASE_URL}video/peppa-demo.mp4`} type="video/mp4" />
            </video>
          </div>
          <p className="note">The film has music. The words on screen are part of the film.</p>
        </Scene>

        <Scene id="inside" scene="inside" className="play">
          <h2>Here&rsquo;s what&rsquo;s inside.</h2>
          <p className="lede">Pick a part to see what it does for your child.</p>
          <ul className="parts" aria-label="Parts">
            {PART_INFO.map((p) => (
              <li key={p.id}>
                <a
                  href={`#inside/${p.id}`}
                  className={`pbtn pbtn-sm ${part === p.id ? 'pbtn-yellow' : 'pbtn-paper'}`}
                  aria-current={part === p.id ? 'true' : undefined}
                  data-part={p.id}
                >
                  <span className="face">{p.name}</span>
                </a>
              </li>
            ))}
          </ul>
          <div className="part-panel" aria-live="polite">
            <h3>{partInfo.name}</h3>
            <p className="part-does">{partInfo.does}</p>
            <p className="part-spec">{partInfo.spec}</p>
          </div>
          <div className="row">
            <Btn onClick={() => stepPart(-1)}>Previous part</Btn>
            <Btn tone="blue" onClick={() => stepPart(1)}>
              Next part
            </Btn>
          </div>
          <p className="note">The parts and their places follow Espressif&rsquo;s own ESP-Mosaico board photos, simplified.</p>
        </Scene>

        <Scene id="dream" scene="dream" className="beat">
          <p className="kicker">One more thing.</p>
          <h2>Same brain. Now it&rsquo;s huggable.</h2>
          <p className="lede">
            This is the Peppa we&rsquo;re making: the same board, sewn into a soft body made for small hands.
          </p>
          <p className="note">Concept design. The prototype above is what works today.</p>
        </Scene>

        <Scene id="close" scene="close" className="hero closing">
          <h2>
            Peppa.
            <br />
            For small hands and big questions.
          </h2>
          <dl className="specs">
            <div>
              <dt>Board</dt>
              <dd>ESP-Mosaico</dd>
            </div>
            <div>
              <dt>Screen</dt>
              <dd>2.16&Prime; touch screen, 480&times;480</dd>
            </div>
            <div>
              <dt>Speaks</dt>
              <dd>
                English, Bahasa Melayu, <span className="nowrap">中文</span>
              </dd>
            </div>
            <div>
              <dt>For</dt>
              <dd>Ages 3 to 6</dd>
            </div>
          </dl>
          <div className="row">
            <LinkBtn href="#snap" tone="orange">
              Play again
            </LinkBtn>
            <LinkBtn href="#hello">Back to the start</LinkBtn>
          </div>
        </Scene>
      </main>

      {openFind && <FindDetail key={openFind} id={openFind} onClose={closeFind} onFindIt={findIt} />}
    </div>
  );
}
