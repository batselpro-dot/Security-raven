module.exports = {
  BRAND_NAME: 'Security Raven',
  EMBED_COLOR: 0x5b21b6,
  ROLES: {
    VERIFIED: 'Verificado 🟩',
    UNVERIFIED: 'No Verificado 🟥'
  },
  CHANNELS: {
    VERIFY: 'verificacion',
    UNVERIFIED_CHAT: 'no-verificados'
  },
  BAN_DURATIONS: [
    { name: '1 segundo (1s)', value: 1 },
    { name: '1 minuto (60s)', value: 60 },
    { name: '1 hora (3 600s)', value: 3600 },
    { name: '1 día (86 400s)', value: 86400 },
    { name: '1 semana (604 800s)', value: 604800 },
    { name: '1 mes (~2 629 746s)', value: 2629746 },
    { name: '1 año (31 536 000s)', value: 31536000 },
    { name: '1 década (~315 360 000s)', value: 315360000 },
    { name: '1 siglo (~3 153 600 000s)', value: 3153600000 },
    { name: '1 milenio (~31 536 000 000s)', value: 31536000000 }
  ],
  ANTISPAM_RANGE: { min: 7, max: 15 },
  QUIZ_REWARD_BEANS: 100,
  QUIZ_BANK: [
    { q: '¿Cuál es el planeta más grande del Sistema Solar?', opts: ['Marte', 'Júpiter', 'Saturno', 'Venus'], ans: 1 },
    { q: '¿En qué año llegó el ser humano a la Luna por primera vez?', opts: ['1965', '1969', '1972', '1959'], ans: 1 },
    { q: '¿Cuántos lados tiene un hexágono?', opts: ['5', '6', '7', '8'], ans: 1 },
    { q: '¿Cuál es el océano más grande de la Tierra?', opts: ['Atlántico', 'Índico', 'Pacífico', 'Ártico'], ans: 2 },
    { q: '¿Qué gas absorben principalmente las plantas para hacer fotosíntesis?', opts: ['Oxígeno', 'Nitrógeno', 'Dióxido de carbono', 'Helio'], ans: 2 },
    { q: '¿En qué país se encuentra la ciudad de Cracovia?', opts: ['Alemania', 'Polonia', 'Chequia', 'Hungría'], ans: 1 },
    { q: '¿Cuánto es 12 × 8?', opts: ['86', '92', '96', '104'], ans: 2 },
    { q: '¿Qué metal tiene el símbolo químico Fe?', opts: ['Flúor', 'Hierro', 'Fósforo', 'Fermio'], ans: 1 },
    { q: '¿Cuál es el río más largo del mundo según la mayoría de mediciones?', opts: ['Nilo', 'Amazonas', 'Danubio', 'Yangtsé'], ans: 1 },
    { q: '¿Qué instrumento mide la presión atmosférica?', opts: ['Termómetro', 'Barómetro', 'Higrómetro', 'Sismógrafo'], ans: 1 }
  ]
};
