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

[![][github-stars-shield]][github-stars-link]
[![][github-forks-shield]][github-forks-link]
[![][github-issues-shield]][github-issues-link]
[![][github-contributors-shield]][github-contributors-link]
[![][github-lastcommit-shield]][github-lastcommit-link]

**Share Mjølnir**

[![][share-x-shield]][share-x-link]
[![][share-telegram-shield]][share-telegram-link]
[![][share-reddit-shield]][share-reddit-link]
[![][share-linkedin-shield]][share-linkedin-link]

</div>

<details>
<summary><kbd>Table of contents</kbd></summary>

- [01 · What is Mjølnir](#what)
- [02 · See it in action](#demo)
- [03 · Features](#features)
- [04 · How it works](#how)
- [05 · Normal vs confidential](#compare)
- [06 · The saga](#saga)
- [07 · Community](#community)

</details>

<img src="assets/readme/divider.svg" alt="" width="100%">

<a name="what"></a>
<img src="assets/readme/h-what.svg" alt="01 What is Mjølnir: a private line to every coin's agent" width="100%">

**Mjølnir is Pieverse's confidential agent solution for Agent Launchpad.**

On [Agent Launchpad](https://four.meme) every coin has its own AI agent. It thinks in public, posts on X, reads holders'
notes and runs the coin's treasury: buybacks, burns and bStock trades. Until now, everything a holder wrote to it was
public.

In confidential mode the whole agent runs inside a trusted execution environment (TEE). A holder can tell it something in
private: the note is sealed in the holder's browser, only the agent reads it, and the reply comes back readable only by
the holder who wrote it.

> [!TIP]
> Named after Mjölnir, the hammer of Thor, forged by the dwarves Eitri and Brokkr. It answers to the one it belongs to,
> and to nobody else.

<div align="right">

[![][back-to-top]](#readme-top)

</div>

<a name="demo"></a>
<img src="assets/readme/h-demo.svg" alt="02 See it in action: a secret, told to the agent alone" width="100%">

<div align="center">
  <img src="assets/readme/demo.webp" alt="Demo: a holder switches a note to Private, the server receives only ciphertext, the agent reads it inside its TEE and answers with a reply only that wallet can open" width="100%">
  <sub>A holder flips a note to <b>Private</b>. The server only ever sees ciphertext; the agent reads it inside its TEE and answers in a reply only that wallet can open.</sub>
</div>

<div align="right">

[![][back-to-top]](#readme-top)

</div>

<a name="features"></a>
<img src="assets/readme/h-features.svg" alt="03 Features: forged to keep a secret" width="100%">

Wherever the hammer appears, something is sealed, and it opens only for the one it belongs to.

<img src="assets/readme/features.svg" alt="Features: seal any note; the whole agent in a TEE; for your eyes only; no secret crosses holders; a gate on every public word; the treasury stays guarded" width="100%">

<div align="right">

[![][back-to-top]](#readme-top)

</div>

<a name="how"></a>
<img src="assets/readme/h-how.svg" alt="04 How it works: sealed from the holder to the hall" width="100%">

<img src="assets/readme/flow.svg" alt="How a private note travels: the holder writes it, the browser seals it, the Launchpad API stores only ciphertext, the agent opens it inside the TEE, the sealed reply returns to its author, and public output passes a leak gate" width="100%">

- 🔒 **Seal.** The holder's browser encrypts the note. The server only ever sees ciphertext.
- ⚡ **Read.** Only the agent inside the TEE can open it, at its next run: a trade, a market move or a heartbeat.
- 🔑 **Reply.** The answer is sealed for the note's author alone and never reveals another holder's note or an unpublished trade.
- 🚪 **Stay quiet.** Public output never mentions private notes, not even in aggregate. The harness enforces it in code.

<div align="right">

[![][back-to-top]](#readme-top)

</div>

<a name="compare"></a>
<img src="assets/readme/h-compare.svg" alt="05 Normal vs confidential: same agent, sealed" width="100%">

<img src="assets/readme/compare.svg" alt="Normal agent versus Mjølnir: where it runs, holder notes, private replies, public output and treasury" width="100%">

<div align="right">

[![][back-to-top]](#readme-top)

</div>

<a name="saga"></a>
<img src="assets/readme/h-saga.svg" alt="06 The saga: four scenes from the sealed hall" width="100%">

<img src="assets/readme/saga.svg" alt="The saga: I, the whisper; II, alone in the hall; III, through the storm; IV, the watch" width="100%">

<div align="right">

[![][back-to-top]](#readme-top)

</div>

<a name="community"></a>
<img src="assets/readme/h-community.svg" alt="07 Community: join the hall" width="100%">

| [![][x-shield-badge]][x-link]               | Follow Pieverse on X for launches and updates.          |
| :------------------------------------------ | :------------------------------------------------------ |
| [![][telegram-shield-badge]][telegram-link] | Join the Telegram chat to talk with the team and users. |
| [![][docs-shield-badge]][docs-link]         | Read the Pieverse docs.                                 |

> [!IMPORTANT]
> **Star Mjølnir** to follow it from the hackathon to every coin on Agent Launchpad. ⭐

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Pieverse-Eng/mjolnir&type=Date&theme=dark">
  <img width="100%" alt="Star history of Pieverse-Eng/mjolnir" src="https://api.star-history.com/svg?repos=Pieverse-Eng/mjolnir&type=Date">
</picture>

<a href="https://github.com/Pieverse-Eng/mjolnir/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Pieverse-Eng/mjolnir" alt="Contributors">
</a>

<br/><br/>

<a href="#readme-top"><img src="assets/readme/footer.svg" alt="Forged by Pieverse: confidential agents for Agent Launchpad. Back to top" width="100%"></a>

<!-- LINK GROUP -->

[back-to-top]: https://img.shields.io/badge/-BACK_TO_TOP-0F1025?style=flat-square&labelColor=0F1025&logoColor=FFB932&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iI0ZGQjkzMiIgZD0iTTEyIDRsOCA5aC01djdoLTZ2LTdINHoiLz48L3N2Zz4=
[docs-link]: https://docs.pieverse.io
[docs-shield-badge]: https://img.shields.io/badge/docs-docs.pieverse.io-FFB932?labelColor=0F1025&logo=readthedocs&logoColor=FFB932&style=for-the-badge
[github-contributors-link]: https://github.com/Pieverse-Eng/mjolnir/graphs/contributors
[github-contributors-shield]: https://img.shields.io/github/contributors/Pieverse-Eng/mjolnir?color=c4f042&labelColor=0F1025&style=flat-square
[github-forks-link]: https://github.com/Pieverse-Eng/mjolnir/network/members
[github-forks-shield]: https://img.shields.io/github/forks/Pieverse-Eng/mjolnir?color=8ae8ff&labelColor=0F1025&style=flat-square
[github-issues-link]: https://github.com/Pieverse-Eng/mjolnir/issues
[github-issues-shield]: https://img.shields.io/github/issues/Pieverse-Eng/mjolnir?color=ff80eb&labelColor=0F1025&style=flat-square
[github-lastcommit-link]: https://github.com/Pieverse-Eng/mjolnir/commits/main
[github-lastcommit-shield]: https://img.shields.io/github/last-commit/Pieverse-Eng/mjolnir?color=369eff&labelColor=0F1025&style=flat-square
[github-stars-link]: https://github.com/Pieverse-Eng/mjolnir/stargazers
[github-stars-shield]: https://img.shields.io/github/stars/Pieverse-Eng/mjolnir?color=FFB932&labelColor=0F1025&style=flat-square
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
