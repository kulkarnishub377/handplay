// How to play every game: the goal, each move, how points work and a few tips.
// A move is [picture, what you do, what happens]. Pictures are in assets/moves, checks are in guide.js.
export const HOWTO = {
  fruit: {
    goal: 'Cut the fruit with a sword before it falls. Never touch a bomb.',
    moves: [
      ['point', 'Point one finger', 'The sword points where your finger points.'],
      ['fist', 'Or make a fist', 'You grip the sword like a real handle. Turn your wrist to turn the blade.'],
      ['swipe', 'Swing fast', 'Only a quick swing cuts. A slow blade does nothing.'],
      ['two', 'Use both hands', 'Two hands hold two swords.'],
    ],
    score: [['Each fruit', '+10'], ['3 or more in one swing', '+5 each'], ['Fruit falls', '1 of 3 lives'], ['Bomb', 'Game over']],
    tips: ['Wait until two or three fruits line up, then cut them in one swing.', 'Bombs hiss and throw sparks. Pull your hand back when you see them.'],
  },
  space: {
    goal: 'Fly through the waves, shoot everything and stay alive.',
    moves: [
      ['move', 'Move your open hand', 'The ship follows your palm and fires by itself.'],
      ['tilt', 'Tilt your hand', 'The ship leans and its shots go the way you tilt.'],
      ['fist', 'Make a fist', 'A shield closes around the ship and throws shots back. It stops your own guns.'],
      ['open', 'Open your hand again', 'The shield drops and its energy fills up.'],
    ],
    score: [['Scout', '10'], ['Rock', '15'], ['Weaver', '20'], ['Gunner', '40'], ['Flagship', '500']],
    tips: ['Gold crystal: triple shot. Blue: full shield. Green: one more life.', 'Every fourth wave brings a flagship. Keep moving sideways and bounce its shots back.'],
  },
  hockey: {
    goal: 'Hit the puck into the other goal. First to 7 wins.',
    moves: [
      ['move', 'Move your palm', 'The yellow mallet on the right follows it.'],
      ['swipe', 'Hit through the puck', 'A fast hand gives a hard shot.'],
      ['open', 'Rest in front of your goal', 'Your mallet blocks shots when you hold still.'],
      ['two', 'Bring in a second hand', 'A hand on the left half steers the red mallet, for two players.'],
    ],
    score: [['Goal', '1 point'], ['Win', '7 points']],
    tips: ['Shots off the side walls are hard for the computer.', 'The computer gets faster each time you score.'],
  },
  rps: {
    goal: 'Beat the robot hand. The first to win three rounds takes the match.',
    moves: [
      ['fist', 'Fist is rock', 'Rock breaks scissors.'],
      ['open', 'Open hand is paper', 'Paper covers rock.'],
      ['peace', 'Two fingers are scissors', 'Scissors cut paper.'],
    ],
    score: [['Round won', '+100'], ['Each win in a row', '+50 more'], ['Match', '3 rounds']],
    tips: ['Change your hand on the third beat and hold it still until the robot shows its move.', 'The robot picks at random. It never looks at your hand first.'],
  },
  snack: {
    goal: 'Eat as much falling food as you can in 60 seconds, using your own mouth.',
    moves: [
      ['head', 'Move your head', 'Line your mouth up under the food.'],
      ['mouth', 'Open your mouth', 'The food goes in when it reaches your lips.'],
      ['shut', 'Close it for chillies', 'A chilli costs time and sets your breath on fire.'],
    ],
    score: [['First bite', '10'], ['Each bite in a row', '+2 more, up to 28'], ['Chilli', '5 seconds lost']],
    tips: ['Missing any food ends the row, so eat the near ones first.', 'Sit far enough back to have room on both sides.'],
  },
  pose: {
    goal: 'Copy the wooden figure with both arms. You have 60 seconds.',
    moves: [
      ['arms', 'Copy both arms', 'The figure is your mirror image: use the arm on the same side.'],
      ['armshold', 'Hold still when they turn green', 'Half a second is enough. Then the next pose comes.'],
    ],
    score: [['Each pose', '+100'], ['Matched quickly', 'up to +120 more']],
    tips: ['Step back until your elbows and hands are in the picture.', 'Red means that arm part is still wrong. Fix the upper arm first.'],
  },
  anime: {
    goal: 'Find all fourteen powers. There is no timer and nothing to lose.',
    moves: [
      ['release', 'Fist, then open', 'Energy beam. Hold the fist longer for a bigger one.'], ['open', 'Open hand', 'Spell circle. It turns with your palm.'],
      ['peace', 'Two fingers', 'Lightning.'], ['rock', 'Index and little finger', 'Fire.'], ['three', 'Three fingers', 'Ice. Let go to throw it.'],
      ['ok', 'OK sign', 'Wind sphere. Let go to burst it.'], ['gun', 'Finger gun', 'Spirit shots.'], ['point', 'One finger', 'Light trail.'],
      ['call', 'Thumb and little finger', 'Thunder from above.'], ['down', 'Thumb down', 'Black hole.'], ['up', 'Thumb up', 'Petal storm.'],
      ['two', 'Two open hands together', 'Giant sphere. Pull them apart to grow it.'], ['twofists', 'Two fists', 'Full power aura.'], ['mouth', 'Open your mouth wide', 'Dragon breath.'],
    ],
    score: [['Powers found', 'out of 14']],
    tips: ['Hold each sign for a moment, with your palm towards the camera.', 'Use a different power in each hand.'],
  },
  clones: {
    goal: 'Call up to eight copies of yourself and fill the room.',
    moves: [
      ['peace', 'Hold up two fingers', 'The clones appear in a cloud of smoke.'],
      ['cross', 'Or cross two pointing fingers', 'The classic sign. It works too.'],
      ['fist', 'Make a fist', 'They vanish again.'],
      ['hold', 'Hold a finger on a button', 'Change the number, the place or the delay.'],
    ],
    score: [],
    tips: ['"Moving late" makes each clone copy you a little later, like a dance line.', 'Stand back so your whole upper body is in the picture.'],
  },
  masks: {
    goal: 'Wear twelve carved masks that move with your own face.',
    moves: [
      ['wipe', 'Pass a hand over your face', 'The mask burns away and the next one appears.'],
      ['mouth', 'Open your mouth', 'The jaw moves with yours. Demons breathe fire.'],
      ['head', 'Turn your head', 'See the mask from the side, with real light and shadow.'],
      ['hold', 'Hold a finger on a picture', 'Pick any mask from the row at the top.'],
    ],
    score: [],
    tips: ['Raise your eyebrows to make the eyes glow.', 'Two people can each wear a mask.'],
  },
  lab: {
    goal: 'See the bones of your hand and measure every joint.',
    moves: [
      ['open', 'Show one or two hands', 'Bones line up with your fingers. 180° means straight.'],
      ['curl', 'Bend a finger', 'Its number falls and its bar gets shorter.'],
      ['tilt', 'Tilt, lean and turn', 'The three dials show how your hand is turned.'],
      ['hold', 'Hold a finger on "Tilt challenge"', 'Match ten degrees at a time against the clock.'],
    ],
    score: [['Angle matched in the challenge', '1 point'], ['Time', '45 seconds']],
    tips: ['Keep your palm towards the camera for the most exact numbers.'],
  },
  draw: {
    goal: 'Paint in the air with light, oil or ink.',
    moves: [
      ['point', 'One finger paints', 'Move slowly for a thick line, quickly for a thin one.'],
      ['peace', 'Two fingers lift the brush', 'Move without painting.'],
      ['fist', 'A fist wipes', 'It rubs out whatever is under it.'],
      ['hold', 'Hold a finger on a button', 'Pick a colour, brush or size, undo, or save the picture.'],
    ],
    score: [],
    tips: ['Neon glows, oil shines like wet paint, ink bleeds into the paper.', 'Save puts a picture in your Downloads folder.'],
  },
  synth: {
    goal: 'Play fifteen real-sounding strings in the air.',
    moves: [
      ['point', 'Pass a finger over a string', 'It is plucked. Low notes left, high notes right.'],
      ['swipe', 'Sweep across', 'Strum a whole chord. Faster is louder.'],
      ['tilt', 'Tilt your hand', 'The note bends and sings.'],
      ['fist', 'Make a fist', 'All strings go quiet.'],
    ],
    score: [],
    tips: ['Every note fits every other one, so nothing sounds wrong.', 'If you hear nothing, click the page once. Browsers need that before they allow sound.'],
  },
};
