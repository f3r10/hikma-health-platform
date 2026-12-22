export const catalog = {
  configurations: {
    title: "Configuraciones",
    subtitle:
      "Ajustes y opciones de configuración que se pueden establecer para toda la aplicación Hikma Health.",
    organizationName: "Nombre de la organización",
    organizationDescription: "El nombre de su organización",
    organizationSaved: "Nombre de la organización guardado correctamente",
    organizationSaveFailed:
      "No se pudo guardar el nombre de la organización: {{message}}",
    overrideLabel: "Anular permisos móviles",
    overrideDescription: "Anula los permisos móviles para todos los usuarios",
    overrideDisabled: "Anulación de permisos móviles desactivada correctamente",
    overrideDisableFailed:
      "No se pudo desactivar la anulación de permisos móviles: {{message}}",
    overrideTitle: "Activar la anulación de permisos móviles",
    overrideQuestion:
      "¿Está seguro de que desea activar la anulación de permisos móviles?",
    overrideType: 'Escriba "{{phrase}}" para confirmar',
    overrideConfirmation:
      "Estoy seguro de que deseo desactivar los permisos en los dispositivos móviles",
    overrideToggled: "Anulación de permisos móviles activada correctamente",
    overrideToggleFailed:
      "No se pudo activar la anulación de permisos móviles: {{message}}",
    invalidConfirmation: "El texto de confirmación no es válido",
    mobileTitle: "Configuraciones móviles",
    operationMode: "Modo de operación",
    operationModeDescription:
      "Controla si la aplicación móvil funciona en línea, sin conexión o si el usuario elige",
    online: "En línea",
    offline: "Sin conexión",
    userChoice: "Elección del usuario",
    operationModeUpdated: "Modo de operación actualizado correctamente",
    operationModeFailed:
      "No se pudo actualizar el modo de operación: {{message}}",
    screenCapture: "Permitir capturas y grabación de pantalla",
    screenCaptureDescription:
      "Desactivado de forma predeterminada. Cuando está activado, los profesionales pueden tomar capturas, grabar y proyectar las historias clínicas desde la aplicación móvil. Los dispositivos aplican el cambio en la próxima sincronización.",
    screenCaptureAllowed:
      "Capturas y grabación de pantalla permitidas en el móvil",
    screenCaptureBlocked:
      "Capturas y grabación de pantalla bloqueadas en el móvil",
    screenCaptureFailed:
      "No se pudo actualizar la configuración de captura de pantalla: {{message}}",
    layoutTitle: "Diseño de la aplicación cliente",
    layoutDescription:
      "Controle lo que ven los profesionales, y en qué orden, dentro de la aplicación móvil. Los cambios llegan a los dispositivos en la próxima sincronización.",
    patientViewActions: "Acciones de la vista del paciente",
    analyticsTitle: "Informes de analítica",
    analyticsDescription:
      "Permite que esta instancia comparta datos analíticos agregados (por ejemplo, conteos de pacientes) cuando lo solicite el servicio de informes de Hikma Health.",
    statusLabel: "Estado:",
    status: {
      registered: "Activado",
      pending_verification: "Pendiente de verificación por Hikma Health",
      unregistered: "Desactivado",
      forbidden:
        "Registrado, pero el servicio de informes denegó el acceso",
      unreachable: "No se pudo contactar al servicio de informes",
    },
    optIn: "Activar los informes de analítica",
    sendReportUrl: "Enviar la URL del informe",
    unsubscribe: "Cancelar la suscripción a los informes de analítica",
    connectedPending: "Conectado; en espera de la verificación de Hikma Health",
    connectedDetailsFailed:
      "Conectado, pero falló el envío de la URL del informe: {{message}}",
    enableFailed: "No se pudieron activar los informes de analítica",
    reportingDisabled: "Informes de analítica desactivados",
    disableFailed: "No se pudieron desactivar los informes de analítica",
    reportUrlSent: "URL del informe enviada",
    reportUrlFailed: "No se pudo enviar la URL del informe",
    aiTitle: "IA",
    serviceUrl: "URL del servicio",
    serviceUrlDescription:
      "URL o dirección IP del servicio de análisis de datos con IA",
    serviceUrlPlaceholder: "https://ai-service.example.com",
    proxyKey: "Clave de API del servicio proxy de IA",
    keyReplace: "Hay una clave guardada. Ingrese un valor nuevo para reemplazarla.",
    proxyKeyEmpty: "Ingrese la clave de API del servicio proxy de IA.",
    keyPlaceholderSet: "••••••••",
    keyPlaceholder: "Ingrese la clave de API",
    anthropicKey: "Clave de API de Anthropic",
    anthropicKeyEmpty: "Ingrese su clave de API de Anthropic.",
    openaiKey: "Clave de API de OpenAI",
    openaiKeyEmpty: "Ingrese su clave de API de OpenAI.",
    geminiKey: "Clave de API de Gemini",
    geminiKeyEmpty: "Ingrese su clave de API de Google Gemini.",
    aiSaved: "Configuración de IA guardada correctamente",
    aiSaveFailed: "No se pudo guardar la configuración de IA: {{message}}",
  },
  patientView: {
    back: "Configuraciones",
    title: "Acciones de la vista del paciente",
    description:
      "Arrastre para reordenar las filas de acciones que los profesionales ven en el expediente del paciente en la aplicación móvil, y desmarque las que desee ocultar. Los cambios llegan a los dispositivos en la próxima sincronización.",
    saving: "Guardando…",
    reset: "Restablecer valores predeterminados",
    saved: "Acciones de la vista del paciente guardadas",
    saveFailed: "No se pudieron guardar las acciones de la vista del paciente",
    show: "Mostrar {{name}}",
    actions: {
      visit_history: {
        label: "Historial de visitas",
        description: "Todas las visitas anteriores de este paciente",
      },
      prescriptions: {
        label: "Recetas",
        description: "Medicamentos recetados a este paciente",
      },
      vitals: {
        label: "Signos vitales",
        description: "Signos vitales registrados a lo largo del tiempo",
      },
      diagnoses: {
        label: "Diagnósticos",
        description: "Diagnósticos y problemas registrados",
      },
    },
  },
  devices: {
    title: "Dispositivos",
    forbidden:
      "Solo los superadministradores pueden ver y administrar los dispositivos registrados.",
    unauthorized:
      "No está autorizado para ver esta página. Solo los superadministradores pueden administrar dispositivos.",
    registerNew: "Registrar dispositivo nuevo",
    editTitle: "Editar dispositivo",
    registeredTitle: "Dispositivo registrado",
    empty: "No se encontraron dispositivos",
    deleteConfirm: "¿Está seguro de que desea eliminar este dispositivo?",
    deleted: "Dispositivo eliminado",
    deleteFailed: "No se pudo eliminar el dispositivo",
    statusChanged: "El estado del dispositivo cambió a {{status}}",
    statusFailed: "No se pudo actualizar el estado del dispositivo",
    pinReset: "Intentos de PIN restablecidos",
    pinResetFailed: "No se pudieron restablecer los intentos de PIN",
    activate: "Activar",
    deactivate: "Desactivar",
    suspend: "Suspender",
    decommission: "Dar de baja",
    resetPin: "Restablecer intentos de PIN ({{count}})",
    columns: {
      name: "Nombre",
      type: "Tipo de dispositivo",
      status: "Estado",
      lastSeen: "Última conexión",
      createdAt: "Fecha de creación",
      actions: "Acciones",
    },
    status: {
      active: "activo",
      inactive: "inactivo",
      suspended: "suspendido",
      decommissioned: "dado de baja",
    },
    types: {
      android: "Android",
      ios: "iOS",
      laptop: "Portátil",
      sync_hub: "Hub de sincronización",
      server: "Servidor",
      other: "Otro",
    },
    hardwareTypes: {
      android_id: "Android ID",
      idfv: "IDFV",
      serial: "Serie",
      mac: "Dirección MAC",
      custom: "Personalizado",
    },
    name: "Nombre",
    nameRequired: "El nombre es obligatorio",
    namePlaceholder: "p. ej., tableta de la clínica A",
    nameDescription: "Un nombre claro para identificar este dispositivo.",
    deviceType: "Tipo de dispositivo",
    deviceTypePlaceholder: "Seleccione el tipo de dispositivo",
    hardwareId: "ID de hardware",
    hardwareIdPlaceholder: "Identificador de hardware opcional",
    hardwareIdDescription:
      "Un identificador de hardware único para este dispositivo (opcional).",
    hardwareIdType: "Tipo de ID de hardware",
    hardwareIdTypePlaceholder: "Seleccione el tipo (opcional)",
    osType: "Tipo de sistema operativo",
    osPlaceholder: "Seleccione o escriba un sistema operativo...",
    osCreate: 'Usar "{{input}}"',
    appVersion: "Versión de la aplicación",
    appVersionPlaceholder: "p. ej., 2.1.0",
    clinics: "Clínicas asignadas",
    unnamedClinic: "Clínica sin nombre",
    clinicsPlaceholder: "Todas las clínicas (sin restricción)",
    clinicsDescription:
      "Seleccione las clínicas con las que este dispositivo debe sincronizar datos. Déjelo vacío para todas las clínicas.",
    saving: "Guardando...",
    updateDevice: "Actualizar dispositivo",
    registerDevice: "Registrar dispositivo",
    updated: "Dispositivo actualizado correctamente",
    registered: "Dispositivo registrado correctamente",
    saveFailed: "No se pudo guardar el dispositivo",
    specsInvalid: "Las especificaciones deben ser un JSON válido",
    regenerateConfirm:
      "¿Está seguro? Regenerar la clave de API invalidará la clave actual. El dispositivo deberá actualizarse con la clave nueva.",
    keyRegenerated: "Clave de API regenerada",
    keyRegenerateFailed: "No se pudo regenerar la clave de API",
    keyTitle: "Clave de API del dispositivo generada",
    keyWarning:
      "Esta clave de API se mostrará una sola vez. Cópiela y guárdela en un lugar seguro antes de continuar.",
    keySaved: "He guardado la clave de API",
    regenerateTitle: "Regenerar clave de API",
    regenerateDescription:
      "Regenerar la clave de API invalidará de inmediato la clave actual. El dispositivo deberá configurarse de nuevo con la clave nueva.",
    regenerating: "Regenerando...",
    regenerate: "Regenerar clave de API",
  },
  connect: {
    title: "Conectar una aplicación móvil",
    descriptionBefore:
      "Al escanear este código, la aplicación móvil sabe con qué servidor sincronizar. No crea una fila en la tabla de abajo — use",
    descriptionAfter:
      "para un hub de sincronización o cualquier cliente que necesite su propia clave de API.",
    stepOpen: "Abra la aplicación Hikma Health en el teléfono o la tableta.",
    stepRegister:
      'En la pantalla de inicio de sesión, toque "Registrar aplicación con código QR".',
    stepCamera: "Apunte la cámara al código de esta página.",
    stepSignIn:
      "Inicie sesión con el correo electrónico y la contraseña del usuario.",
    serverAddress: "Dirección del servidor",
    copy: "Copiar la dirección del servidor",
    addressHint:
      "Esta es la dirección codificada en el código de arriba. Debe ser accesible desde el teléfono, no solo desde este navegador.",
    unreachable:
      "Esta dirección solo se resuelve en el equipo donde está abierto este navegador, así que un teléfono no podrá alcanzarla. Abra esta página en la dirección pública del servidor antes de escanear.",
    insecure:
      "Este servidor se sirve por HTTP sin cifrar. El tráfico entre la aplicación y el servidor no estará cifrado — use HTTPS en producción.",
  },
  storage: {
    title: "Almacenamiento de archivos",
    intro:
      "Dónde se guardan los archivos cargados, los adjuntos de formularios y el contenido educativo. Las cargas nuevas van al backend seleccionado aquí; los archivos que ya se cargaron siguen sirviéndose desde donde se guardaron originalmente. Activo en este momento:",
    provider: "Proveedor de almacenamiento",
    switching:
      "Al guardar, las cargas nuevas irán a {{selected}}. Los archivos existentes se quedan donde están y siguen funcionando — cada backend conserva sus propias credenciales, así que {{active}} sigue pudiendo leerse.",
    secretReplace:
      "Hay un valor guardado. Ingrese un valor nuevo para reemplazarlo.",
    valueSet: "Hay un valor guardado",
    verified: "Conexión de almacenamiento verificada en {{ms}} ms",
    testFailed: "La prueba de conexión falló: {{message}}",
    removed: "{{label}} quitado",
    removeFailed: "No se pudo quitar {{label}}: {{message}}",
    saved: "Configuración de almacenamiento guardada",
    saveFailed:
      "No se pudo guardar la configuración de almacenamiento: {{message}}",
    connected: "Conectado en {{ms}} ms. {{message}}",
    probeFailed: 'Falló en el paso "{{step}}": {{message}}',
    testing: "Probando…",
    test: "Probar conexión",
    saving: "Guardando…",
    testBeforeSave: "Pruebe la conexión antes de guardar.",
  },
};
