import { serializeStatement } from '../shared/openui/serialize.js';
import type { RequestData, Turn } from '../shared/contracts.js';
import { ScreenDocument } from '../shared/openui/document.js';

const workoutFixture = `root = Screens([s1, s2, s3, s4, s5], s1)

s1 = Screen([t1, alert1, list1, f1, cue1])
t1 = Text("HIIT Core & Conditioning", "title")
alert1 = Alert("info", "Quick 10-minute high-energy circuit. Have water nearby.")
list1 = List([li1, li2, li3])
li1 = ListItem("Dynamic Warm-up (2 min)", "bullet")
li2 = ListItem("High Knees & Plank Intervals (6 min)", "bullet")
li3 = ListItem("Cooldown & Decompression (2 min)", "bullet")
f1 = FollowUps(["Start Warm-up", "Swap exercises"])
cue1 = Cue("Welcome to today's circuit. Tap Start Warm-up when you are set.")

s2 = Screen([t2, kw2, timer2, f2, cue2])
t2 = Text("Dynamic Warm-up", "title")
kw2 = Keyword("30s", "Arm circles & torso twists")
timer2 = Timer("Warm-up Interval", 30)
f2 = FollowUps(["Next Exercise", "Add 15s"])
cue2 = Cue("Open up your chest and shoulders. Breathe steadily.")

s3 = Screen([t3, kw3, timer3, f3, cue3])
t3 = Text("Circuit Block A: High Knees", "title")
kw3 = Keyword("45s", "Target pace: 120 bpm")
timer3 = Timer("High Knees", 45)
f3 = FollowUps(["Catch breath", "Skip to rest"])
cue3 = Cue("Drive your knees up to hip level, landing softly on the balls of your feet.")

s4 = Screen([t4, timer4, f4, cue4])
t4 = Text("Active Recovery", "title")
timer4 = Timer("Rest & Hydrate", 30)
f4 = FollowUps(["Resume circuit", "Need more rest"])
cue4 = Cue("Breathe in deep through your nose, out through your mouth. Hydrate.")

s5 = Screen([t5, kw5, cue5])
t5 = Text("Session Complete!", "title")
kw5 = Keyword("100%", "Great effort today")
cue5 = Cue("Outstanding work completing the circuit. Take a minute to stretch and recover.")
`;

export function mockTurn(request: RequestData, fixture: string): Turn {
  const last = request.messages.at(-1)?.content.trim().toLowerCase() ?? '';
  const fence = (code: string) => '```openui\n' + code + '\n```';

  if (['load wiring sample', '/demo'].includes(last)) {
    return {
      reply: 'Wiring fixture loaded. This is deterministic, not a model interpreting your skill.\n' +
        fence('root = Screens([])') + '\n' +
        fence(fixture)
    };
  }

  if (['/start', 'start workout', 'hi', 'hello', 'start warm-up'].includes(last)) {
    return {
      reply: "Here is your guided workout session. Let's get moving!\n" +
        fence('root = Screens([])') + '\n' +
        fence(workoutFixture)
    };
  }

  const doc = new ScreenDocument();
  if (request.state.ui_state) doc.apply(fence(request.state.ui_state));
  const screens = doc.screens;
  const index = screens.findIndex(s => s.key === doc.cursor);

  if (['next', 'back', 'next exercise'].includes(last) && screens.length) {
    const target = screens[Math.max(0, Math.min(screens.length - 1, index + (last === 'back' ? -1 : 1)))];
    return {
      reply: 'Fixture cursor moved.\n' +
        fence(`root = Screens([${screens.map(s => s.key).join(', ')}], ${target.key})`)
    };
  }

  if (/^change value to (\d{1,2})$/.test(last) && doc.program.includes('count1 =')) {
    const value = Number(last.match(/\d+/)![0]);
    return {
      reply: 'Fixture values patched under their existing names.\n' +
        fence(
          serializeStatement('count1', 'Keyword', [String(value), 'Sample value']) + '\n' +
          serializeStatement('count2', 'Keyword', [String(value), 'Second sample value'])
        )
    };
  }

  if (last.includes('more rest') || last.includes('add 15s')) {
    return {
      reply: 'Adjusted rest duration for you.\n' +
        fence(serializeStatement('timer4', 'Timer', ['Rest & Hydrate', 45]))
    };
  }

  return {
    reply: 'Mock only understands /demo, next, back and change value to 6. It does not read your skill. Edit the fixture/mock, test a local OpenUI patch in Builder tools, or explicitly enable a live provider.'
  };
}