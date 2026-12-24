const DICTS = {
  es: {
    blacklisted: 'Estás en la blacklist y no puedes usar comandos de barra.',
    noPerm: 'No tienes permisos suficientes para ejecutar este comando.',
    antiRaidOn: 'Sistema Anti-Raid activado.',
    antiRaidOff: 'Sistema Anti-Raid desactivado.',
    balance: (beans) => `Tienes **${beans}** Frijoles.`
  },
  en: {
    blacklisted: 'You are blacklisted and cannot use slash commands.',
    noPerm: 'You do not have enough permissions for this command.',
    antiRaidOn: 'Anti-Raid system enabled.',
    antiRaidOff: 'Anti-Raid system disabled.',
    balance: (beans) => `You have **${beans}** Beans.`
  },
  pl: {
    blacklisted: 'Jesteś na czarnej liście i nie możesz używać komend ukośnych.',
    noPerm: 'Nie masz wystarczających uprawnień do tego polecenia.',
    antiRaidOn: 'System Anti-Raid włączony.',
    antiRaidOff: 'System Anti-Raid wyłączony.',
    balance: (beans) => `Masz **${beans}** Fasolek.`
  }
};

function t(lang, key, ...args) {
  const dict = DICTS[lang] || DICTS.es;
  const val = dict[key] ?? DICTS.es[key];
  return typeof val === 'function' ? val(...args) : val;
}

module.exports = { t };
