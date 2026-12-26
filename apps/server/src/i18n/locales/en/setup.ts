export const catalog = {
  title: "Set up Hikma Health",
  step: "Step {{current}} of {{total}} · {{title}}",
  steps: {
    unlock: "Unlock setup",
    organization: "Your organization",
    admin: "Your administrator account",
  },
  intro:
    "The setup token is printed in the server logs when it starts, or is the SETUP_TOKEN value you configured for this deployment.",
  fields: {
    token: "Setup token",
    organizationName: "Organization name",
    clinicName: "Brigade name",
    country: "Country (optional)",
    city: "City (optional)",
    adminName: "Your name",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm password",
    passwordHint: "At least 8 characters. Common passwords are not allowed.",
  },
  acknowledgement:
    "This system will hold patient health data. I am responsible for who gets access and for backups.",
  buttons: {
    back: "Back",
    wait: "Please wait...",
    finish: "Finish setup",
    continue: "Continue",
  },
  insecure: {
    title: "This connection is not secure",
    body: "This page was loaded over plain HTTP, so the setup token and your password can be read by anyone on the network. Use an https:// address before entering them if you can.",
  },
  done: {
    title: "You're set up",
    body: "Sign in with the email and password you just chose. Next, invite your team, pair a mobile device, and set up backups.",
    signIn: "Sign in",
  },
  errors: {
    enterToken: "Enter the setup token",
    organizationName: "Enter your organization's name",
    clinicName: "Enter a brigade name",
    adminName: "Enter your name",
    adminEmail: "Enter a valid email address",
    passwordMismatch: "Passwords do not match",
    acknowledgement: "Confirm that you are responsible for this data",
    tokenIncorrect: "That setup token is not correct",
    tokenExpired: "That setup token is no longer valid",
    alreadyComplete:
      "This server has already been set up. Sign in with your administrator account.",
    network: "Could not reach the server. Check your connection and try again.",
    passwordMin: "Password must be at least 8 characters",
    passwordMax:
      "Password is too long. Use at most 72 characters, fewer if it has accents or emoji",
    rateLimited: "Too many attempts. Try again in {{minutes}} minute(s).",
  },
};
