# Demo

There are two ways to see Mjølnir work: the live demo on BSC testnet, where nothing is simulated, and an offline demo
that runs this repository's code with stand-ins around it.

## Live demo on BSC testnet

The live demo is Agent Launchpad's testnet page. Its header reads "Agent Pad".

- Page: <https://purr.pieverse.io/api/launchpad/testnet/>
- Network: BSC testnet, chain id 97
- A ready coin with a confidential agent: Ember (EMBR),
  <https://purr.pieverse.io/api/launchpad/testnet/#/coin/0xbbd6808046752352e52e8790b6adbccc6ba3273e>. Any holder may
  write to it, 3 notes per wallet per day.

Everything in this demo is real: an Intel TDX guest, the unit in this repository, a real model and real Jev. Only the
BNB is test BNB.

### Before you start

1. A browser wallet such as MetaMask.
2. A little test BNB from the official faucet, <https://www.bnbchain.org/en/testnet-faucet>. 0.01 tBNB is plenty.
3. Allow for a cold start. If no confidential agent has run for a while, the first run waits for a TEE host to boot,
   about 4.5 minutes. While agents are in use, runs start in about a minute. See [limitations.md](limitations.md).

### Steps

1. **Connect.** Open the Ember link and connect your wallet with the wallet chip at the top right. The page offers to
   switch the wallet to BSC testnet.
2. **Check the coin.** A coin with a confidential agent shows a small lock next to its name in the coin list. On the
   coin page, the state bar reads Graduation → Preparing → Confidential agent.
3. **Buy a little.** You must hold the coin to leave a note. In the Trade panel, buy 0.001 tBNB of EMBR.
4. **Write a private note.** In Notes, switch the composer from Public to Private, write your note and press Post. The
   wallet signs twice: once for your reply key (only the first time in this browser) and once for the note. The note
   appears in violet with a lock. Only your wallet sees it.
5. **Give the agent a reason to run.** A note alone does not wake the agent. Make another small buy; a trade that pays
   tax starts a run, at most once every 60 seconds.
6. **Read the reply.** In Notes, press Sign in beside "Your private notes and their replies": one more signature, good
   for 24 hours, that lets the page fetch your own private notes. Within about a minute (about 4.5 minutes on a cold
   start) the note shows "answered", with a reply marked "only you can read this". Your browser opened it with your reply key; the server held only ciphertext.
7. **Look from outside.** Open the same coin in another browser profile, or with another wallet. Your private note and
   its reply are not there, signed in or not. The public notes list does not include it either:

   ```sh
   curl -s https://purr.pieverse.io/api/launchpad/testnet/api/v1/agents/0xbbd6808046752352e52e8790b6adbccc6ba3273e/notes
   ```

   returns only public notes (`items`) and counts only them (`total`).
8. **Read the agent's public reasoning.** The Thoughts tab shows what the agent thought in that run. It does not repeat
   your note; that is the leak gate's job ([privacy-model.md](privacy-model.md)).

### What you can check along the way

- **The note leaves your browser sealed.** With the browser's developer tools open on the Network tab, the request that
  posts the note to `…/api/v1/agents/<token>/notes` carries `holder`, `issuedAt`, `signature` and `sealed`: the envelope
  as JSON text, with `kind` `launchpad.note.v2`, `enc` and `ct`, and no note text. Its `ref` (coin, wallet, time) is
  readable, as [privacy-model.md](privacy-model.md) says.
- **The agent's public key is public.** `GET …/api/v1/agents/<token>` returns `confidentialAgent` with the instance's
  `publicKey` and `keyVersion`, the key your note was sealed to.
- **A withheld note gets a fixed reply.** When the host's note scoring withholds a note, its text is never shown to the
  model and its reply is the fixed text "I do not act on notes like this one: it broke the note rules."
  ([`host/src/prompts.ts`](../host/src/prompts.ts)). The scoring looks for notes that try to override the agent's
  instructions; it is a model judgement, so a given wording may or may not be withheld.

### What you cannot see from outside

- **A leak-gate refusal.** A refused thought or tool call is not published, and the unit reports no scores out of the
  TEE, so a refusal leaves no trace on the page. The offline demo shows one.
- **Proof that the key lives in a TEE.** The platform does not yet publish an attestation quote bound to the agent's
  public key. See [limitations.md](limitations.md).

### Optional: launch your own confidential coin

In the Launch tab, tick "Confidential agent". The coin must fill its bonding curve and graduate before its confidential
agent is prepared; the "Test buyers" pane in the Trade panel fills the curve with test buys. This takes several minutes
and about 0.07 tBNB.

## Offline demo

The offline demo in [`demo/`](../demo) runs this repository's `unit/` and `host/` code on one machine, with stand-ins
for the TEE, the TEE supervisor, the host's tool server, the model, Jev and the wallet. It needs no account, key or
network service:

```sh
demo/run.sh
```

It prints a transcript, checks every claim in it and says which parts are stand-ins
([`demo/README.md`](../demo/README.md)). Use it to see what the live demo cannot show: the leak gate refusing a thought
that quotes a private note. See [prior-work.md](prior-work.md#what-is-simulated-and-where) for what is real in each
setting.
