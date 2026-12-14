// Will at the Switchback: in the back of the truck, playing a handheld.
// How to write this is explained in index.ts.
const words = `
# hello
[wave] Hey! Cold enough for you? | Oh, hi! Don't mind me. | [happy] You found the lay-by.

# trodden
[surprised] Oof. | [surprised] Hey! | There goes my last life. | [surprised] Mind the console!

# air
[surprised] That was the last lap. | [surprised] Give me a bit of warning next time.

# warned
[laugh] Cheers for the warning. | [happy] Again.

# rolled
[shake] Hang on. I'll turn the screen round.

# start
[wave] Hello! Welcome to the Switchback.
I come here when the snow starts to stick.
You can see the whole train from up here.
-> menu

# again
Still snowing? Good. | Back for more snow? | [happy] Hey again.
-> menu

# menu
> What are you doing back here? -> truck
> Can I drive the truck? -> drive
> Is that a fox? -> fox
> Where does the tunnel go? -> tunnel
> Stay warm. -> bye

# truck
[think] Trying to beat this one level.
Last time I looked up it was still light.

# drive
[nod] Keys are in it. I'll stay back here.
[happy] If you get all four wheels off the ground, give me a bit of warning.

# fox
[happy] That's a fox.
He used to sit a lot further away.

# tunnel
Up to the Relay. It's quiet up there. Good sky.

# bye
[wave] Mind the ice! | [wave] Drive safe. Or don't, I'm in the back.
-> end

// ---- in the village's bath, across the water from whoever drove him down to it ----
// (soakin is what he says as he settles; soak is where talking to him there begins)

# soakin
[happy] Ohh. That's the stuff. | [happy] I can't feel my ears. | Is my hair frozen?

# soak
[happy] I left my socks outside. | [sleepy] I live here now. | [happy] Good, isn't it?
-> soakmenu

# soakmenu
> Whose bath is this? -> soakwhose
> What are we looking at? -> soakview
> Ready to go? -> soakwork
> Mm. -> soakbye

# soakwhose
The village's. Everybody's, really.
You wash at the spout first. I'm told there's a sign.
(There is no sign.)

# soakview
The town, down there. That string of lights is the road to it.
The tall one's the tower. It answers, sometimes.

# soakwork
[think] In a minute.
(He does not say which minute.)

# soakbye
[happy] Mm. | [sleepy] Five more minutes. | [wave] I'll be right here.
-> end

// ---- when the towers have answered ----

# answered
[happy] Fur. In this weather. Good call. | [surprised] Whoa. | [happy] Oh, *much* warmer.
`;

export default words;
