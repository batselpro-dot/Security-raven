const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { BAN_DURATIONS, ANTISPAM_RANGE } = require('./configConstants');

const commandBuilders = [
  new SlashCommandBuilder()
    .setName('active-system')
    .setDescription('Activa el sistema de Anti-Raid')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('disable-system')
    .setDescription('Desactiva el sistema de Anti-Raid')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Configura y despliega el sistema de verificación')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) =>
      o.setName('metodo').setDescription('Método de verificación').setRequired(true)
        .addChoices({ name: 'Manual', value: 'manual' }, { name: 'Código', value: 'code' })
    )
    .addStringOption((o) => o.setName('titulo').setDescription('Título del embed').setRequired(false))
    .addStringOption((o) => o.setName('descripcion').setDescription('Descripción del embed').setRequired(false))
    .addStringOption((o) => o.setName('boton').setDescription('Texto del botón').setRequired(false)),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Elige banear temporal o permanentemente a un usuario')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('user').setDescription('Usuario a banear').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón del baneo').setRequired(false)),

  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Advierte a un usuario (al pasar de 3 warns banea por 1 año)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('Usuario a advertir').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón').setRequired(true)),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsa a un usuario del servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName('user').setDescription('Usuario a expulsar').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón').setRequired(false)),

  new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Silencia a un usuario por X segundos')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('Usuario').setRequired(true))
    .addIntegerOption((o) => o.setName('time').setDescription('Tiempo en segundos (máx 2419200)').setMinValue(1).setMaxValue(2419200).setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón').setRequired(false)),

  new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Bloquea o desbloquea a un usuario para usar comandos /')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('Usuario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Otorga permiso total de comandos e inmunidad al kick del bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('Usuario').setRequired(true)),

  new SlashCommandBuilder()
    .setName('forbidden-channel')
    .setDescription('Activa o quita un canal prohibido (banea a quien escriba ahí)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Canal a marcar o desmarcar').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('config')
    .setDescription('Ajusta estrictez, idioma y opciones de Security Raven')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('antispam')
    .setDescription('Define mensajes por segundo para baneo permanente (7 a 15)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((o) =>
      o.setName('number').setDescription('Cantidad de mensajes por segundo').setMinValue(ANTISPAM_RANGE.min).setMaxValue(ANTISPAM_RANGE.max).setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Guía de comandos en barra de Security Raven'),

  new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Desbanea a un usuario por su ID')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((o) => o.setName('old_user').setDescription('ID del usuario baneado').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón del desbaneo').setRequired(false)),

  new SlashCommandBuilder()
    .setName('quiz')
    .setDescription('Quiz de 8 preguntas (gana 100 Frijoles al completarlo)'),

  new SlashCommandBuilder()
    .setName('saldo')
    .setDescription('Consulta tu cantidad de Frijoles disponibles')
];

const BAN_DURATION_CHOICES = BAN_DURATIONS;

module.exports = {
  commandsJSON: commandBuilders.map((c) => c.toJSON()),
  BAN_DURATION_CHOICES
};
