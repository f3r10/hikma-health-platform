export const catalog = {
  title: "Configurar Hikma Health",
  step: "Paso {{current}} de {{total}} · {{title}}",
  steps: {
    unlock: "Desbloquear la configuración",
    organization: "Su organización",
    admin: "Su cuenta de administrador",
  },
  intro:
    "El token de configuración aparece en los registros del servidor al iniciar, o es el valor SETUP_TOKEN que configuró para esta instalación.",
  fields: {
    token: "Token de configuración",
    organizationName: "Nombre de la organización",
    clinicName: "Nombre de la brigada",
    country: "País (opcional)",
    city: "Ciudad (opcional)",
    adminName: "Su nombre",
    email: "Correo electrónico",
    password: "Contraseña",
    confirmPassword: "Confirmar contraseña",
    passwordHint:
      "Al menos 8 caracteres. No se permiten contraseñas comunes.",
  },
  acknowledgement:
    "Este sistema guardará datos de salud de pacientes. Soy responsable de quién tiene acceso y de los respaldos.",
  buttons: {
    back: "Atrás",
    wait: "Espere...",
    finish: "Finalizar configuración",
    continue: "Continuar",
  },
  insecure: {
    title: "Esta conexión no es segura",
    body: "Esta página se cargó por HTTP sin cifrar, así que el token de configuración y su contraseña pueden ser leídos por cualquier persona en la red. Use una dirección https:// antes de ingresarlos, si puede.",
  },
  done: {
    title: "La configuración está lista",
    body: "Inicie sesión con el correo y la contraseña que acaba de elegir. Después, invite a su equipo, empareje un dispositivo móvil y configure los respaldos.",
    signIn: "Iniciar sesión",
  },
  errors: {
    enterToken: "Ingrese el token de configuración",
    organizationName: "Ingrese el nombre de su organización",
    clinicName: "Ingrese el nombre de la brigada",
    adminName: "Ingrese su nombre",
    adminEmail: "Ingrese un correo electrónico válido",
    passwordMismatch: "Las contraseñas no coinciden",
    acknowledgement: "Confirme que usted es responsable de estos datos",
    tokenIncorrect: "Ese token de configuración no es correcto",
    tokenExpired: "Ese token de configuración ya no es válido",
    alreadyComplete:
      "Este servidor ya fue configurado. Inicie sesión con su cuenta de administrador.",
    network:
      "No se pudo contactar al servidor. Revise su conexión e intente de nuevo.",
    passwordMin: "La contraseña debe tener al menos 8 caracteres",
    passwordMax:
      "La contraseña es demasiado larga. Use como máximo 72 caracteres; menos si incluye tildes o emojis",
    rateLimited: "Demasiados intentos. Intente de nuevo en {{minutes}} minuto(s).",
  },
};
