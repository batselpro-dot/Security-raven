const { REST, Routes } = require('discord.js');
const { commandsJSON } = require('./src/commands');

async function deploy() {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID;
  if (!token || !clientId) {
    throw new Error('Faltan DISCORD_TOKEN o CLIENT_ID en las variables de entorno.');
  }

  const rest = new REST({ version: '10' }).setToken(token);
  console.log(`Registrando ${commandsJSON.length} comandos...`);
  await rest.put(Routes.applicationCommands(clientId), { body: commandsJSON });
  console.log('Comandos registrados correctamente.');
}

deploy().catch((err) => {
  console.error('[deploy-commands]', err);
  process.exit(1);
});
