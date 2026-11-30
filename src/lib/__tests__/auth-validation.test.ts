import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { signupSchema } from "../auth-validation";

const validSignup = {
  name: "Taylor",
  email: "taylor@example.com",
  password: "StrongPass1!",
};

describe("signup validation", () => {
  it("accepts a valid email and strong password", () => {
    assert.equal(signupSchema.safeParse(validSignup).success, true);
  });

  it("rejects malformed email addresses", () => {
    const result = signupSchema.safeParse({ ...validSignup, email: "not-an-email" });
    assert.equal(result.success, false);
    if (!result.success) assert.equal(result.error.issues[0].path[0], "email");
  });

  it("rejects passwords missing the required strength criteria", () => {
    for (const password of ["shortA!", "lowercase1!", "NoSpecialChar1"]) {
      assert.equal(signupSchema.safeParse({ ...validSignup, password }).success, false);
    }
  });
});
