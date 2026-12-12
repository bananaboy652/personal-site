// Will at the Switchback: a weekend in the snow.
// How to write this is explained in index.ts.
const words = `
# hello
[wave] Hey! Cold enough for you? | Oh, hi! Don't mind me. | [happy] I get to pick the music.

# trodden
[surprised] Oof. | [wink] That's one. | I just saved! | [surprised] I'll remember that.

# start
[wave] Oh, hey. Got the place to ourselves.
I came up to watch it start snowing.
[happy] That was Friday.
-> menu

# again
Still snowing? Good. | Back for more snow? | [happy] Hey again.
-> menu

# menu
> What are you playing? -> game
> Can I drive? -> drive
> Did you just honk? -> horn
> Is that a fox? -> fox
> Stay warm. -> bye

# game
It's this little racing game. You can get off the track just past the first bend.
[happy] There's a whole town back there.
No idea who built it. There isn't even a road in.

# drive
[nod] Keys are in it. I'll stay back here.
(He tightens the wrist strap.)
[happy] Reckon we can get all four wheels off?

# horn
[shake] Couldn't have been me. I'm back here.
(He puts a small remote in his pocket.)

# fox
He comes up here when he hears the music.
[think] Or the rustle of the crisps.

# bye
[wave] Mind the ice! | [wink] Bet you can clear the bridge.
-> end

// ---- across the water from whoever drove him down to the bath ----

# soakin
[happy] Ohh. That's the stuff. | [sleepy] Can't feel my knees. | [happy] Good call.

# soak
[happy] Snow in my hair, toes cooking. | [sleepy] I live here now. | [happy] Good, isn't it?
-> soakmenu

# soakmenu
> Whose bath is this? -> soakwhose
> What are we looking at? -> soakview
> Where's the handheld? -> soakgame
> Mm. -> soakbye

# soakwhose
The village's. Everybody's, really.
You wash at the spout first. I'm told there's a sign.
(There is no sign.)

# soakview
The town, down there. That string of lights is the road to it.
Sometimes you can hear the last train from here.

# soakgame
[think] In the truck.
(He checks under the water.)
Definitely in the truck.

# soakbye
[happy] Mm. | [sleepy] Five more minutes. | [wave] I'll be right here.
-> end

// ---- when the towers have answered ----

# answered
[happy] Fur. In this weather. Good call. | [surprised] Whoa. | [happy] Oh, *much* warmer.
`;

export default words;
