<div align="center"><a name="readme-top"></a>

<img src="assets/readme/hero.svg" alt="Mjølnir: the confidential agent for Agent Launchpad, forged by Pieverse" width="100%">

<br/><br/>

<a href="https://four.meme"><img src="assets/readme/btn-launchpad.svg" alt="Agent Launchpad" height="46"></a>&nbsp;
<a href="https://www.pieverse.io"><img src="assets/readme/btn-website.svg" alt="Website" height="46"></a>&nbsp;
<a href="https://docs.pieverse.io"><img src="assets/readme/btn-docs.svg" alt="Docs" height="46"></a>&nbsp;
<a href="https://x.com/pieverse_io"><img src="assets/readme/btn-x.svg" alt="Follow @pieverse_io on X" height="46"></a>&nbsp;
<a href="https://t.me/pieversechat"><img src="assets/readme/btn-telegram.svg" alt="Telegram" height="46"></a>

<br/><br/>

<img src="assets/readme/badges.svg" alt="TEE · Intel TDX · BNB Smart Chain · Four.meme · Notes sealed in browser · Live on mainnet &amp; testnet" height="34">

<br/><br/>

<img src="assets/readme/ticker.svg" alt="Mjølnir: tell the agent. No one else hears." width="100%">

<br/><br/>

### Tell the coin's agent a secret. No one else hears it.

On [Agent Launchpad](https://four.meme) every coin has its own AI agent: it thinks in public, posts on X, reads holders'
notes and runs the coin's treasury. **Mjølnir** is Pieverse's confidential agent. The whole agent runs inside a trusted
execution environment, a holder's note is sealed in their browser, and the reply opens only for the wallet that wrote it.

<br/>

<img src="assets/readme/demo.webp" alt="Demo: a holder switches a note to Private, the server receives only ciphertext, the agent reads it inside its TEE and answers with a reply only that wallet can open" width="100%">

<sub>A holder flips a note to <b>Private</b>. The server only ever sees ciphertext; the agent reads it inside its TEE and answers in a reply only that wallet can open.</sub>

</div>


<br/>

<img src="assets/readme/bento.svg" alt="What Mjølnir does: the whole agent lives in a TEE; seal any note; for your eyes only; no secret crosses holders; a gate on every public word; the treasury stays guarded; normal agent versus Mjølnir" width="100%">

<br/><br/>

<img src="assets/readme/flow.svg" alt="How it works: the holder writes a note, the browser seals it, the Launchpad API stores only ciphertext, the agent opens it inside the TEE, the sealed reply returns to its author, and public output passes a leak gate" width="100%">

<details>
<summary><b>How a private note travels</b></summary>

- 🔒 **Seal.** The holder's browser encrypts the note. The server only ever sees ciphertext.
- ⚡ **Read.** Only the agent inside the TEE can open it, at its next run: a trade, a market move or a heartbeat.
- 🔑 **Reply.** The answer is sealed for the note's author alone and never reveals another holder's note or an unpublished trade.
- 🚪 **Stay quiet.** Public output never mentions private notes, not even in aggregate. The harness enforces it in code.

</details>

<br/>

<img src="assets/readme/saga.svg" alt="The saga: I, the whisper; II, alone in the hall; III, through the storm; IV, the watch" width="100%">

<br/><br/>

<div align="center">

> Named after **Mjölnir**, the hammer of Thor, forged by the dwarves Eitri and Brokkr.<br/>
> It answers to the one it belongs to, and to nobody else.

<br/>

[![][x-shield-badge]][x-link]
[![][telegram-shield-badge]][telegram-link]
[![][docs-shield-badge]][docs-link]

**Share Mjølnir** &nbsp;
[![][share-x-shield]][share-x-link]
[![][share-telegram-shield]][share-telegram-link]
[![][share-reddit-shield]][share-reddit-link]
[![][share-linkedin-shield]][share-linkedin-link]

</div>

<br/>

<a href="#readme-top"><img src="assets/readme/footer.svg" alt="Forged by Pieverse: the Pieverse cat seals a note with Mjølnir at the forge. Back to top" width="100%"></a>

<!-- LINK GROUP -->

[docs-link]: https://docs.pieverse.io
[docs-shield-badge]: https://img.shields.io/badge/docs-docs.pieverse.io-FFB932?labelColor=0F1025&logo=readthedocs&logoColor=FFB932&style=for-the-badge
[share-linkedin-link]: https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2FPieverse-Eng%2Fmjolnir
[share-linkedin-shield]: https://img.shields.io/badge/-share%20on%20linkedin-0F1025?labelColor=0F1025&logo=linkedin&logoColor=white&style=flat-square
[share-reddit-link]: https://www.reddit.com/submit?title=Mj%C3%B8lnir%3A%20the%20confidential%20agent%20for%20Agent%20Launchpad&url=https%3A%2F%2Fgithub.com%2FPieverse-Eng%2Fmjolnir
[share-reddit-shield]: https://img.shields.io/badge/-share%20on%20reddit-0F1025?labelColor=0F1025&logo=reddit&logoColor=white&style=flat-square
[share-telegram-link]: https://t.me/share/url?text=Mj%C3%B8lnir%3A%20the%20confidential%20agent%20for%20Agent%20Launchpad&url=https%3A%2F%2Fgithub.com%2FPieverse-Eng%2Fmjolnir
[share-telegram-shield]: https://img.shields.io/badge/-share%20on%20telegram-0F1025?labelColor=0F1025&logo=telegram&logoColor=white&style=flat-square
[share-x-link]: https://x.com/intent/post?text=Mj%C3%B8lnir%3A%20the%20confidential%20agent%20for%20Agent%20Launchpad%20%E2%9A%A1&url=https%3A%2F%2Fgithub.com%2FPieverse-Eng%2Fmjolnir
[share-x-shield]: https://img.shields.io/badge/-share%20on%20x-0F1025?labelColor=0F1025&logo=x&logoColor=white&style=flat-square
[telegram-link]: https://t.me/pieversechat
[telegram-shield-badge]: https://img.shields.io/badge/telegram-join_the_chat-26A5E4?labelColor=0F1025&logo=telegram&logoColor=white&style=for-the-badge
[x-link]: https://x.com/pieverse_io
[x-shield-badge]: https://img.shields.io/badge/follow-@pieverse__io-F2EFE9?labelColor=0F1025&logo=x&logoColor=white&style=for-the-badge
