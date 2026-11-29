// Will at the Switchback: in the back of the truck, among the parcels.
// How to write this is explained in index.ts.
const words = `
# hello
[wave] Hey! Cold enough for you? | Oh, hi! Don't mind me. | [happy] You found the lay-by.

# trodden
[surprised] Oof. | [surprised] Hey! | I'm not a parcel. | [surprised] Mind the console!

# start
[wave] Hello! Welcome to the Switchback.
I'm supposed to be delivering these.
I'm *also* supposed to be on level four.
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
It's warmer than it looks. Parcels are *excellent* insulation.
And nobody asks you to do things when you're cargo.

# drive
[nod] Keys are in it. I'll stay back here.
Take the corners gently. I'm not strapped in.
(He does not look worried.)

# fox
[happy] That's a fox.
He knows somewhere good. Follow him if he goes.

# tunnel
Up to the Relay. It's quiet up there. Good sky.

# bye
[wave] Mind the ice! | [wave] Drive safe. Or don't, I'm in the back.
-> end

// ---- in the village's bath, across the water from whoever drove him down to it ----
// (soakin is what he says as he settles; soak is where talking to him there begins)

# soakin
[happy] Ohh. That's the stuff. | [happy] Now *this* is a delivery. | Don't tell the depot.

# soak
[happy] The parcels can wait. They're parcels. | [sleepy] I live here now. | [happy] Good, isn't it?
-> soakmenu

# soakmenu
> Whose bath is this? -> soakwhose
> What are we looking at? -> soakview
> Shouldn't we be delivering? -> soakwork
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

// ---- when the tower has answered somebody, and he has turned into his sona ----

# answered
[happy] Fur. In this weather. Good call. | [surprised] Whoa. | [happy] Oh, *much* warmer.
`;

export default words;
