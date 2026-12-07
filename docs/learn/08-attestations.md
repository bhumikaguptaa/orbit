# Attestations (Ethereum Attestation Service)

An **attestation** is a signed statement in a shared format: "X says this about Y." EAS is a public contract that stores them, so other apps can read Orbit's records without knowing Orbit's contracts.

Orbit's format (the **schema**):

```
address member, address circle, uint8 round, uint8 status
```

`status`: 1 on time, 2 late, 3 missed, 4 circle completed. The **attester** is Orbit's `RecordRegistry`, which only accepts reports from circles the factory made.

**Important:** anyone can write attestations with the same schema. A reader must check that the attester is Orbit's registry.

**Trade-off:** attestations are public and name your wallet. That is why the private proof exists: it shows a fact about the records without showing which wallet.

**Try it:** make a payment, then open "See your attestations" on My Record.

**Check yourself**
1. Why check the attester?
2. Does the private proof hide the attestations?

<details><summary>Answers</summary>

1. Otherwise anyone could write a fake "on time".
2. No. It hides which of them are yours from the person you send the proof to.
</details>
