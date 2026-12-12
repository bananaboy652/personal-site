// Will at the Overlook: sat against the log by the fire, playing something.
// How to write this is explained in index.ts.
const words = `
# hello
[wave] Oh! Hi. | [wave] Hey, you made it. | [happy] Oh, a person! | Pull up some grass.

# trodden
[surprised] Oof. | [surprised] Hey! | [surprised] Mind the console! | There's a whole island to stand on.

# start
[wave] Hey. Mind the cable.
(He takes a plug out of his pocket.)
Actually, you're grand. It's this end that's loose.
-> menu

# again
Back again? | Oh, you again. Good. | [happy] There you are.
-> menu

# menu
> What is this place? -> place
> What are you playing? -> game
> Who are you? -> who
> You camping here? -> camping
> See you around. -> bye

# place
It's my website. Sort of.
Most people put a photo of themselves on theirs. I put a cliff.
[think] The tower was here when I arrived. It does its own thing.

# game
[focus] I was trying to get the water right on this tiny little screen.
So I brought it down here to compare.
[happy] It's two pixels deep. I'm delighted with it.
> Can I see? -> see
> Fair enough. -> menu

# see
(He tilts the screen. For a second the reflection and the picture are exactly the same.)
I did make a slightly bigger one.

# who
[happy] I'm Will. I make things, and then I make things to put the things on.
You're standing in one of them.

# camping
I came up here on a Thursday for the sunset.
[think] I'll head down when I get bored.
> Which Thursday? -> thursday
> Good plan. -> menu

# thursday
[happy] Exactly.

# bye
[wave] Mind the cliff! | [wave] Come back whenever. | Watch out for the owl. He judges.
-> end

// ---- when the towers have answered ----

# answered
[happy] There I am. | [surprised] Oh! It answered you. | [happy] Much better. Thanks.

// ---- what he says when somebody opens a project's page ----

# project
Ooh, good pick. | That one was fun. | [think] I still need to write that one up. | [happy] Oh, that one.

# project:this-portfolio-website
You're looking at it. Very meta. | That one's this one.

# project:induct-access-control
That's the startup. Doors, but smarter.

# project:fpv-racing-drone
Fast, loud, and mostly carbon fibre.

# project:bionic-hand
Fully modelled. Mostly assembled. Very patient.

# project:altoids-handheld-console
A whole console in a mint tin. | [happy] I do like a handheld.

# project:counter-strike-cv-aim-bot
Strictly academic. *Honest.*

# project:hardware-hacking
A Game & Watch that does more than it was meant to.

# project:games-console-mk3
Third time's the charm. The first board that worked.

# project:digital-microscope
You can see the weave in a thread. Threads are *wild*.

# project:blender-3d-modeling
[happy] A gallery of things made of triangles. Like me.

# project:games-console-mk2
The second one. The buttons got a board of their own.

# project:alexa-hal-9000-mod
I'm sorry, Dave. | It only wants to play you music.

# project:custom-character-figurine
A birthday present with a light in it.

# project:games-console-mk1
[happy] The very first one. Everybody starts with a kit.

# project:custom-monitor-backlighting
Red lights. *Very* red.

# project:msla-and-fdm-3d-printing
Twelve kilos of plastic and counting.
`;

export default words;
