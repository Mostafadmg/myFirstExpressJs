import * as argon2 from "argon2";
const password = "marketspace-demo-only";

const firstHash = await argon2.hash(password);
const secondHash = await argon2.hash(password);
console.log({ firstHash, secondHash });

const correctPasswordMatches = await argon2.verify(firstHash, password);
const wrongPasswordMatches = await argon2.verify(firstHash, "not-the-password");

console.log({ correctPasswordMatches, wrongPasswordMatches });
