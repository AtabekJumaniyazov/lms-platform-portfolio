import { describe, expect, it } from "vitest";
import { captchaOptions } from "./captcha";

describe("captchaOptions", () => {
  it("passes a token from the form", () => {
    const fd = new FormData();
    fd.set("captchaToken", "abc");
    expect(captchaOptions(fd)).toEqual({ captchaToken: "abc" });
  });
  it("is undefined when the widget is off or the token is empty", () => {
    expect(captchaOptions(new FormData())).toBeUndefined();
    const fd = new FormData();
    fd.set("captchaToken", "");
    expect(captchaOptions(fd)).toBeUndefined();
  });
});
