import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getCookie } from "@tanstack/react-start/server";
import { Option } from "effect";
import Token from "@/models/token";
import { isSetupComplete } from "@/lib/setup/is-setup-complete";

export const checkWebSession = createServerFn({ method: "GET" }).handler(
  async () => {
    if (!(await isSetupComplete())) {
      return { isValid: false, setupRequired: true };
    }
    const token = Option.fromNullable(getCookie("token"));
    return Option.match(token, {
      onNone: () => {
        deleteCookie("token");
        return { isValid: false, setupRequired: false };
      },
      onSome: async (value) => {
        const user = await Token.getUser(value);
        const isValid = Option.isSome(user);
        if (!isValid) deleteCookie("token");
        return { isValid, setupRequired: false };
      },
    });
  },
);

/** Send a signed-in admin to the app, or an unfinished server to setup. */
export async function gatePublicEntry() {
  const { isValid, setupRequired } = await checkWebSession();
  if (setupRequired) {
    throw redirect({ to: "/setup", replace: true });
  }
  if (isValid) {
    throw redirect({ to: "/app" });
  }
}
