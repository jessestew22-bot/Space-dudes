// ---------- SCRIPT: every line in the game, in story order ----------
// Lines are [speaker, text, mood?]. Speakers: crew ids, 'P' (player), 'O' (the captured one), 'narr', 'radio:<speaker>'.
// W = who you play ('jesse' | 'ian'), O = the other one.
//
// Story spine (every scene has to agree with it):
// - Four of the five went down in the dropship. The player missed the launch (J: his AI booked it for Thursday;
//   Ian: busy sneaking the hockey tape into J's bunk).
// - Something grabbed the dropship. It crashed, the crew split up, its 3 fuel cells scattered. The player follows in the
//   STARSTANG, and that landing burns the tank. No fuel, no going home.
// - Rich is behind Grumblemaw in the caves (gives his boots). E is in the crystal caverns (tunes your blaster).
//   Big T is on an acid island (shares his remedy). The other main guy is held in the hive.
// - RP is not crew. He came to deliver a pizza to the Three Moons Mall. The order was from the hive queen.
// - Seth is not crew. He heard the mayday and flew over. His jet seats one, so he drops a crate on the ridge: the
//   Afterburner, which gets you through laser curtains. The mall cop has the last fuel cell locked up behind them.
// - Whole crew + full tank -> hive -> queen -> the planet goes critical -> up the shaft, magma behind you -> home.
//   RP and Seth get themselves out (the truck flies). Seth finally gets his drag race with Big T.
const pick = (W, j, i) => (W === 'jesse' ? j : i);

const SCRIPT = {
  intro: (W, O) => [
    ['narr', 'Orbit of KELSO-7. The salvage ship STARSTANG 5.0.'],
    ['narr', '0600. The dropship heads for the surface with four of the crew. There are five on the roster.'],
    ...pick(W,
      [['jesse', 'My AI put the launch on my calendar for Thursday.'], ['jesse', 'It\'s Tuesday. My AI says the crew left early. Rude.']],
      [['ian', 'I was busy.'], ['ian', '...Returning something. Don\'t ask.'], ['narr', 'He was sneaking a VHS tape into J\'s bunk. It took forty minutes.']]),
    ['narr', '0614. The radio crackles.'],
    ['radio:richie', 'DUDE. DUDE! Something just GRABBED the dropship! We\'re going DOWN!', 'yell'],
    ['radio:bigt', 'BROWN TOWN IS GOING DOWN TOWN!!', 'yell'],
    ['narr', 'Static. Nothing for two hours. Then one more message.'],
    ...pick(W,
      [['radio:ian', '...It\'s Ian. We crashed. Everybody got split up. Something big dragged me underground.'],
       ['radio:ian', 'The dropship\'s fuel cells went everywhere. You\'ll want those. Bring snacks.']],
      [['radio:jesse', 'It\'s J! We crashed, everybody split up, and something HUGE dragged me underground!', 'yell'],
       ['radio:jesse', 'The fuel cells are scattered all over! My AI says I\'m fine! My AI is not down here!', 'yell']]),
    ['narr', 'Signal lost.'],
    ...pick(W, [['jesse', 'Okay. Solo rescue. My AI gives me 73.6 percent.'], ['jesse', '...It rounded up.']], [['ian', 'Great. Love that for me.']]),
    ['narr', 'You take the STARSTANG down after them. The landing burns the whole tank.'],
  ],
  mission: (W, O) => ['MISSION', `Find RICH, E and BIG T. Find 3 FUEL CELLS so the STARSTANG can fly. Then go get ${CREW[O].name}.`],

  cliff: W => pick(W,
    [['jesse', 'My AI says I can make that jump.'], ['jesse', '...My AI has been wrong before. I need more jump.']],
    [['ian', 'Wall. Tall. Cool.'], ['ian', 'I\'m gonna need more jump than I\'ve got.']]),

  richie: W => [
    ['richie', 'AAAH! DUDE! Don\'t SNEAK up on me!', 'yell'],
    ...pick(W,
      [['jesse', 'I just killed a worm the size of a bus. That was sneaking?'], ['richie', 'I had my eyes CLOSED, dude.']],
      [['ian', 'There was a giant worm. There was a whole fight.'], ['richie', 'I had my eyes CLOSED, dude.']]),
    ['narr', 'You peel Rich out of the goo.'],
    ['richie', 'When that thing grabbed me I jumped SO hard I jumped twice. In midair.'],
    ['richie', 'Turns out these space boots do that. Here. You take \'em. I\'m done jumping for today.'],
    ['P', 'What are you gonna wear?'],
    ['richie', 'Space socks, dude.'],
    ['richie', 'E ran up past that big cliff, by the way. Swinging a sword at stuff. You know how he gets.'],
  ],
  richieGift: ['JUMPY BOOTS', 'Press JUMP again in midair to double jump. Rich wants them back. Eventually.'],

  eli: W => [
    ['eli', 'Oh great. It\'s the rescue-party brothers.'],
    ['richie', 'He\'s so happy to see us.'],
    ...pick(W,
      [['jesse', 'My AI says swords are 80 percent of space combat.'], ['eli', 'Your AI is right. Don\'t tell it I said that.']],
      [['ian', 'Why did you bring a sword to space?'], ['eli', 'Why DIDN\'T you?']]),
    ['eli', 'Hand me your blaster.'],
    ['narr', 'E taps it twice with the flat of his sword. It starts to hum.'],
    ['eli', 'ANIME DRAW. Hold the trigger. Feel it. Let go.'],
    ['eli', 'That\'s the whole lesson. Purple crystal breaks if you mean it.'],
    ['eli', 'Big T fell through the floor further down. I could hear him yelling "worth it."'],
  ],
  eliGift: ['ANIME DRAW', 'Hold FIRE to charge, let go to blast. Charged shots shatter purple crystal. Hold DOWN while charging to blast the floor.'],

  bigt: W => [
    ['bigt', 'BROWN TOWN, BABY! You found me!', 'yell'],
    ['P', pick(W, 'Big T! How\'d you even get out here?', 'You\'re on an island. In acid.')],
    ['bigt', 'Walked. Through the acid. I\'ve been drinking my own remedy all day.'],
    ['bigt', 'Packed it from my bathroom cabinet before we launched. Here. Your turn.'],
    ...pick(W,
      [['jesse', 'My AI says that\'s forty percent cough syrup.'], ['bigt', 'And SIXTY percent COURAGE!', 'yell']],
      [['ian', '...The label says "not for internal use."'], ['bigt', 'I SAID DON\'T READ THE LABEL!', 'yell']]),
    ['P', 'So why didn\'t you just walk out?'],
    ['bigt', 'I was WAITING for you. It\'s called LOYALTY.'],
    ['bigt', 'Also there\'s a light on past the acid, way east. And I swear I smell PIZZA.'],
  ],
  bigtGift: ['BATHROOM CABINET', 'Acid can\'t hurt you now. Swim in it. Energy refilled. Don\'t ask what was in it.'],

  rp: W => [
    ['rp', 'Welcome to Slice O Heaven! Best pie on KELSO-7. Also the only pie on KELSO-7.'],
    ['P', pick(W, 'RP?! What are you doing on an alien planet?', 'RP. Why.')],
    ['rp', 'Somebody ordered a large. Thirty minutes or it\'s free, kid. I don\'t do free.'],
    ['rp', 'The ticket says "GLORBAX, THE HIVE." Nobody\'s come to pick it up.'],
    ['eli', 'The thing that kidnapped our friend ordered a PIZZA?'],
    ['rp', 'Extra cheese. Look, you guys okay? Is everybody okay? Is anybody missing?'],
    ['richie', 'One guy and some fuel, dude.'],
    ['rp', 'Fuel cell! The mall cop dragged a glowing thing into the security wing. Lasers all over the door. You\'d have to be stupid fast.'],
    ['rp', 'But some jet pilot flew over and dropped a crate up on the ridge. Straight up through the skylight. Said it\'s for you.'],
    ['bigt', 'That\'s SETH! That\'s gotta be SETH!', 'yell'],
    ['rp', 'Nice guy. Ordered a small. Now, you bring me shiny bug bits, I make you something good.'],
  ],
  rpBack: W => pickOf([
    ['rp', 'Hey, kid! You eating? You look like you fought a wall.'], ['rp', 'Fresh out of the oven. The oven\'s also shooting sparks. Ignore that.'], ['rp', 'Is everybody okay? Good. Is everybody HUNGRY?'], ['rp', 'You bring me shinies, I bring you greatness.'],
  ]),
  seth: W => [
    ['radio:seth', 'Heyyy, you made it up. Sorry about the walk. Parking was weird.'],
    ['P', pick(W, 'Seth! Can you fly us out?', 'Seth. You have a jet. We need a jet.')],
    ['radio:seth', 'It\'s a one-seater, man. I checked. Twice.'],
    ['radio:seth', 'But you can have the afterburner. It\'s in the crate. Straps right on.'],
    ['richie', 'Off your JET? Don\'t you NEED that?'],
    ['radio:seth', 'Nah. It\'s chill. I\'ve got, like, a spare one.'],
    ['bigt', 'SETH! When this is over, me and you. Drag race. The 5.0 versus the JET.', 'yell'],
    ['radio:seth', 'Whatever you want, dude. I\'ll be up here.'],
  ],
  sethGift: ['AFTERBURNER', 'Press DASH to rocket forward, even in midair. Nothing can touch you mid-dash. Blast straight through laser curtains.'],

  fuel: (n, crewDone, O) => [`FUEL CELL ${n}/3`,
    n < 3 ? 'The STARSTANG needs three to make orbit.' : crewDone ? `Tank's full and the crew's together. The hive gate is just west of here. Time to go get ${CREW[O].name}.` : 'Tank\'s full. Now round up the rest of the crew.'],

  tape: W => pick(W, [
    ['jesse', 'Is that...'], ['jesse', 'SPORTS PAGES VOL. 46. FANTASTIC HOCKEY FIGHTS.'],
    ['narr', 'A sticky note on the case: "Thought this was far enough. -I"'],
    ['jesse', 'Ian brought this on the dropship. Just to hide it from me. On a different PLANET.'], ['jesse', '...I\'m keeping it. Out of spite.'],
  ], [
    ['ian', 'No.'], ['ian', 'SPORTS PAGES VOL. 46. I put this in J\'s bunk this MORNING.'],
    ['narr', 'A sticky note on the case: "Nice try. -J"'],
    ['ian', 'He found it, took it on the dropship, and hid it on an alien planet. In under an hour.'], ['ian', '...Respect. Still not keeping it.'],
  ]),
  tapeGift: ['SECRET: THE TAPE', 'It\'s riding home with you. Whether anyone likes it or not.'],
  cassette: (n, total) => [`KSPC TAPE ${total}/7`, `"${TAPES[n].name}." Play it any time from the pause menu.`],

  gateFirst: (W, O) => [
    ['P', pick(W, 'Ian\'s in there. Gotta be.', 'J\'s in there. I can hear him narrating.')],
    ['P', 'We only go in once: whole crew, full tank, then straight back out.'],
  ],
  gateOpen: (W, O) => [
    ['bigt', 'That door is BREATHING. Doors don\'t BREATHE.'],
    ...pick(W, [['radio:ian', '...Guys. I can hear you through the door. Open the door.']],
      [['radio:jesse', 'GUYS! I can hear you! My AI says the door is friendly!'], ['eli', 'It\'s not friendly.']]),
    ['richie', 'Okay. Everybody shoot it on three. One, two...'], ['richie', 'AAH!', 'yell'],
    ['narr', 'Rich fires early. Then everybody does. The door gives up.'],
  ],

  boss: {
    worm: W => [
      ['narr', 'The dust on the floor starts to jump.'],
      ...pick(W, [['jesse', 'My AI says that\'s a small earthquake.'], ['jesse', '...It\'s changing its answer.']], [['ian', 'Please be a small earthquake.'], ['ian', '...It has teeth. Okay.']]),
    ],
    prism: W => [
      ['eli', 'Look at this guy. Look how he\'s FLOATING.'],
      ['richie', 'Dude, he bounced my shot back! He\'s all mirrors!'],
      ['eli', 'Then break the mirrors. Hold the trigger. Mean it.'],
    ],
    cop: W => [
      ['narr', 'A siren. A spotlight. A very small, very serious mustache.'],
      ['bigt', 'MALL COP! Everybody act like you\'re SHOPPING!', 'yell'],
      ['eli', 'It\'s been closed for years, T.'],
      ['bigt', 'ACT LIKE YOU\'RE SHOPPING FROM YEARS AGO!', 'yell'],
    ],
    queen: (W, O) => [
      ['narr', 'Something enormous unfolds from the ceiling.'],
      [O, pick(W, 'Hey. Over here. In the goo. Take your time.', 'HI GUYS! Over here! In the goo!')],
      ['richie', 'DUDE. DUDE. SHE\'S HUGE.', 'yell'],
      ['bigt', 'She took our guy AND she stiffed RP on a pizza. That\'s TWO strikes.', 'yell'],
      ['eli', 'Shoot the eye.'],
    ],
  },
  freed: W => pick(W, [
    ['ian', '...Took you long enough.'], ['jesse', 'I had a scheduling conflict.'], ['ian', 'With the MISSION.'], ['jesse', 'My AI is very sorry. ...It says it isn\'t.'],
  ], [
    ['jesse', 'IAN! I knew you\'d come! My AI predicted it!'], ['ian', 'Your AI had the launch on Thursday.'], ['jesse', 'And it\'s Tuesday, and you came anyway. Checkmate.'], ['ian', 'That\'s not what checkmate means.'],
  ]),
  critical: [
    ['narr', 'The queen hits the floor. The whole hive shudders. Deep below, something goes critical.'],
    ['bigt', 'Why is the FLOOR making THAT noise?!', 'yell'],
    ['radio:rp', 'Uh, kid? The mall\'s on fire. I\'m leaving! The truck flies! It\'s a DELIVERY truck!', 'yell'],
    ['radio:seth', 'Yeah, so, the planet\'s about to pop. No rush. Well. Some rush.'],
    ['richie', 'The wall broke! There\'s a shaft! UP UP UP, DUDE!', 'yell'],
  ],
  escape: ['GET TO THE SHIP', 'Go LEFT out of the arena, then climb. The magma is climbing too. The shaft comes out right by the ship.'],

  // non-blocking chatter over the crew's heads. [who, line]. P-lines are skipped.
  barks: {
    surface: [['richie', 'Did that rock just look at me?'], ['bigt', 'I give this planet a four.'], ['eli', 'The sky\'s doing a lot.']],
    caves: [['richie', 'Nope. Nope. Nope.'], ['eli', 'Why does everything down here glow.'], ['bigt', 'I\'d live here. Put a couch right there.'], ['richie', 'Something touched my sock.']],
    crystal: [['eli', 'Okay. This part\'s nice.'], ['richie', 'Dude, I can see like nine of me.'], ['bigt', 'NOBODY LICK ANYTHING. I already tried.']],
    acid: [['bigt', 'Water\'s GREAT!'], ['richie', 'It\'s bubbling, dude. Why is it bubbling.'], ['eli', 'Do not splash me.']],
    mall: [['bigt', 'They\'ve got a FOOD COURT!'], ['eli', 'I remember malls having fewer lasers.'], ['richie', 'That mannequin moved. It MOVED.'], ['bigt', 'I could bus every one of these tables.']],
    frost: [['richie', 'I gave away my BOOTS, dude.'], ['eli', 'It\'s cold. That\'s my whole review.'], ['bigt', 'BROWN TOWN\'S A SNOW TOWN!']],
    hive: [['eli', 'The wall has a pulse.'], ['richie', 'I\'m calm. I\'m calm. Who touched me?'], ['bigt', 'Smells like a gym bag in here.'], ['eli', 'Don\'t step on the eggs. ...You stepped on an egg.']],
    fight: [['richie', 'GET IT GET IT GET IT!'], ['bigt', 'YEAH! THAT\'S THE STUFF!'], ['eli', 'On your left.'], ['ian', 'Behind you. Never mind. Got it.'], ['jesse', 'My AI says duck! ...Sorry, it said "duct."']],
    low: [['bigt', 'You good? You don\'t LOOK good!'], ['eli', 'Maybe don\'t get hit.'], ['richie', 'Dude, your suit\'s beeping!']],
    shaft: [['richie', 'GO GO GO GO GO!'], ['bigt', 'IT\'S GETTING WARM!'], ['eli', 'Less talking. More up.'], ['ian', 'I just got un-glued. I\'d like to stay that way.'], ['jesse', 'My AI says we\'re fine! Climb FASTER!']],
  },
  objective: () => {
    const c = G.crew, f = Object.keys(G.fuel).length, O = CREW[G.other].name;
    if (G.escape) return 'Get to the ship. Up the shaft. NOW.'; if (!c.richie) return 'Find RICH. Drop into the caves east of the ship and keep heading down.'; if (!c.eli) return 'Find E. Double jump the big cliff on the surface, east of the wreck.';
    if (!c.bigt) return G.dead.prism ? 'Find BIG T. Blast through the crystal floor and drop into the acid depths.' : 'Blast through the purple crystal, west side of the caverns.'; if (!G.seen.rp) return 'Swim east through the acid. Something smells like pizza.'; if (!G.ab.dash) return 'Climb up through the mall skylight to the ridge. Seth dropped a crate.';
    if (!G.dead.cop) return 'Dash through the laser curtain in the food court, into the security wing.'; if (f < 3) return `${3 - f} more fuel cell${f < 2 ? 's' : ''}. One in the caves up the tall chimney, one behind Refracto, one past the mall cop.`; if (!G.gateOpen) return 'Whole crew, full tank. Head west from the security wing to the hive gate.'; if (!G.dead.queen) return `Get through the hive. Get ${O} back.`; return 'Go home.';
  },

  ending: (W, tape) => [
    [230, 'radio:seth', 'Hey Big T. Race you to the jump gate?'],
    [400, 'bigt', 'IT\'S A 5.0, BABY! HIT IT!', 'yell'],
    [600, 'richie', 'Dude. Whose playlist is this?'],
    [770, 'jesse', 'My AI made it. "Songs for Leaving Exploding Planets, Vol. 1."'],
    [980, 'ian', '...It\'s good. I hate that it\'s good.'],
    [1160, 'eli', 'Oh great. It\'s the road-trip brothers.'],
    [1330, 'radio:rp', 'I\'ve still got her large. Extra cheese. Who wants it?'],
    [1500, 'bigt', 'BAD BOYS FOR LIFE! ...IN SPACE!', 'yell'],
    ...(tape ? [[1700, 'narr', pick(W, 'J slides SPORTS PAGES VOL. 46 into Ian\'s bag. Ian doesn\'t notice. Yet.', 'Ian slides SPORTS PAGES VOL. 46 under J\'s seat. J doesn\'t notice. Yet.')]] : []),
  ],
};
const TAPES = [{ name: 'Four Went Down', tr: 'title' }, { name: 'Glow Worm Shuffle', tr: 'caves' }, { name: 'Mirror Mirror', tr: 'crystal' }, { name: 'Brown Town Bounce', tr: 'acid' }, { name: 'Food Court After Dark', tr: 'mall' }, { name: 'One-Seater', tr: 'frost' }, { name: 'Songs for Leaving Exploding Planets', tr: 'ending' }];
// RP's menu
const MENU = [
  { id: 'pep', name: 'EXTRA PEPPERONI', desc: 'Every shot hits harder.', cost: 45 }, { id: 'esp', name: 'DOUBLE ESPRESSO', desc: 'Charge your blaster twice as fast.', cost: 55, need: 'charge' },
  { id: 'knot', name: 'GARLIC KNOTS', desc: 'Max energy +30.', cost: 40 }, { id: 'bag', name: 'DELIVERY BAG', desc: 'Pulls in pickups. Bugs drop double shinies.', cost: 50 }, { id: 'wings', name: 'HOT WINGS', desc: 'Your dash burns right through bugs.', cost: 70, need: 'dash' },
];
