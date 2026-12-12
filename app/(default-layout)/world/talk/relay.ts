// Will at the Relay: flat on his back in the grass, looking at the sky.
// How to write this is explained in index.ts.
const words = `
# hello
(He lifts a hand without looking away from the sky.) | Shh. Stars. | [happy] Oh, hi. Lie down, it's better.

# start
Hey.
I'd wave properly, but I've only just got comfortable.
There's room. Lie down. It's better from here.
-> menu

# again
Still here. Still stars. | [happy] Back again?
-> menu

# menu
> What are you looking at? -> looking
> What is this place? -> place
> Is that your cat? -> cat
> What is that sound? -> sound
> Leave him to it. -> bye

# looking
I was following one of the little satellites.
Then I blinked and there were two.
[happy] I'm trying to keep an eye on both of them now.

# place
[think] I really like those lights they put on the tops of masts.
I'm meant to be looking at the stars and every few seconds I'm looking at the mast again.
I think I just like knowing it's still on.

# sound
The wire singing?
> No, the other one. -> noise
> Yeah. -> menu

# noise
(He takes one earbud out.)
...
[think] I thought that was you.

# cat
Nobody's cat. Everybody's cat.
Runs the station. I just lie here.

# bye
(He lifts a hand.) | [sleepy] Mm. Night.
-> end

// ---- when the towers have answered ----

# trodden
[surprised] Oof. | [surprised] Hey! | I'm *lying* here. | [surprised] That's my stomach.

# answered
[happy] Oh. Hello, me. | It never does that when I ask. | [happy] That's better. Warmer, too.

// ---- lying beside him ----

# stars
(You lie back. The grass is cold and the sky is enormous.)
Good, isn't it.
> How long have you been out here? -> long
> What's that one that's moving? -> moving
> Did you see that? -> meteor
> Just watch for a while. -> end

# long
[sleepy] Since the blue went out of it.
I'll go in when my back goes numb.

# moving
A satellite. Somebody's weather, or somebody's telly.
It's so quiet up there, and it's *so* busy.

# meteor
[surprised] I did!
[happy] Make a wish. I used mine on the cat.
`;

export default words;
