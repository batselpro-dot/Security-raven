const http = require('http');
const crypto = require('crypto');
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionsBitField,
  MessageFlags,
  AuditLogEvent
} = require('discord.js');

const { BRAND_NAME, EMBED_COLOR, ROLES, CHANNELS, QUIZ_REWARD_BEANS, QUIZ_BANK } = require('./configConstants');
const { connectMongo, getGuildConfig, getMemberState, MemberState } = require('./dbMongo');
const { t } = require('./utils-i18n');
const { safeReply, safeUpdate } = require('./utilsSafeInteraction');

const port = Number(process.env.PORT) || 3000;
http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('OK - Security Raven');
  }
  res.writeHead(404);
  res.end('Not found');
}).listen(port, () => console.log(`[HTTP] Escuchando en puerto ${port}`));

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ]
});

const pendingBans = new Map();
const spamTracker = new Map();
const channelActionTracker = new Map();
const activeQuizzes = new Map();
const verifyCodes = new Map();

function isWhitelisted(cfg, userId) {
  return Array.isArray(cfg.whitelist) && cfg.whitelist.includes(userId);
}

function isBlacklisted(cfg, userId) {
  return Array.isArray(cfg.blacklist) && cfg.blacklist.includes(userId);
}

function getForbiddenChannels(cfg) {
  return Array.isArray(cfg.forbiddenChannels) ? cfg.forbiddenChannels : [];
}

function getAntiNukeChannelSettings(cfg) {
  const limit = Number(cfg.channelNukeLimit) || 3;
  const windowSec = Number(cfg.channelNukeWindow) || 3;
  return { limit, windowSec, windowMs: windowSec * 1000 };
}

async function applyTempBan(guild, userId, seconds, reason, sourceUser = null) {
  await guild.members.ban(userId, { reason }).catch(() => null);
  const until = new Date(Date.now() + seconds * 1000);
  await MemberState.findOneAndUpdate(
    { guildId: guild.id, userId },
    { $set: { tempBanUntil: until, tempBanReason: reason } },
    { upsert: true }
  );
  if (sourceUser) {
    await sourceUser.send(
      `## 💔 Has sido baneado 💔\nHas sido Baneado del _${guild.name}_ por está razón:\n**${reason}**. Serás desbaneado en ${seconds} segundos.`
    ).catch(() => null);
  }
}

async function processExpiredTempBans() {
  try {
    await connectMongo();
    const now = new Date();
    const expired = await MemberState.find({ tempBanUntil: { $ne: null, $lte: now } }).limit(50);
    for (const item of expired) {
      const guild = client.guilds.cache.get(item.guildId) || await client.guilds.fetch(item.guildId).catch(() => null);
      if (guild) {
        await guild.members.unban(item.userId, 'Fin de baneo temporal (Security Raven)').catch(() => null);
      }
      item.tempBanUntil = null;
      item.tempBanReason = null;
      await item.save().catch(() => null);
    }
  } catch (err) {
    console.error('[tempBanChecker]', err.message);
  }
}

async function handleChannelNukeEvent(guild, auditType, targetId, actionLabel) {
  try {
    const cfg = await getGuildConfig(guild.id);
    if (!cfg.antiRaidActive) return;

    const logs = await guild.fetchAuditLogs({ type: auditType, limit: 3 }).catch(() => null);
    const entry = logs?.entries?.find((e) => e.target?.id === targetId) || logs?.entries?.first();
    if (!entry || !entry.executor) return;

    const executorId = entry.executor.id;
    if (executorId === client.user.id || isWhitelisted(cfg, executorId)) return;

    const { limit, windowSec, windowMs } = getAntiNukeChannelSettings(cfg);
    const key = `${guild.id}:${executorId}`;
    const now = Date.now();
    const list = (channelActionTracker.get(key) || []).filter((ts) => now - ts <= windowMs);
    list.push(now);
    channelActionTracker.set(key, list);

    if (list.length >= limit) {
      channelActionTracker.delete(key);
      await guild.members.ban(executorId, {
        reason: `Anti-Nuke Canales: ${list.length} acciones (${actionLabel}) en ${windowSec}s`
      }).catch(() => null);
    }
  } catch (err) {
    console.error(`[handleChannelNukeEvent:${actionLabel}]`, err.message);
  }
}

client.once('ready', async () => {
  console.log(`[BOT] Conectado como ${client.user.tag}`);
  await connectMongo().catch((e) => console.error('[Mongo]', e.message));
  processExpiredTempBans();
  setInterval(processExpiredTempBans, 60 * 1000);
});

client.on('guildMemberAdd', async (member) => {
  try {
    const cfg = await getGuildConfig(member.guild.id);
    if (isWhitelisted(cfg, member.id)) return;

    if (cfg.antiRaidActive) {
      const actionReason = `Anti-Raid activo (${cfg.strictness}) — ${BRAND_NAME}`;
      if (cfg.strictness === 'strict') {
        await member.ban({ reason: actionReason }).catch(() => null);
        return;
      }
      if (cfg.strictness === 'mild') {
        await member.kick(actionReason).catch(() => null);
        return;
      }
    }

    if (cfg.verifyConfig?.unverifiedRoleId) {
      await member.roles.add(cfg.verifyConfig.unverifiedRoleId).catch(() => null);
    }
  } catch (err) {
    console.error('[guildMemberAdd]', err.message);
  }
});

client.on('channelCreate', async (channel) => {
  if (!channel.guild) return;
  await handleChannelNukeEvent(channel.guild, AuditLogEvent.ChannelCreate, channel.id, 'crear');
});

client.on('channelDelete', async (channel) => {
  if (!channel.guild) return;
  await handleChannelNukeEvent(channel.guild, AuditLogEvent.ChannelDelete, channel.id, 'borrar');
});

client.on('channelUpdate', async (oldChannel, newChannel) => {
  if (!newChannel.guild) return;
  await handleChannelNukeEvent(newChannel.guild, AuditLogEvent.ChannelUpdate, newChannel.id, 'modificar');
});

client.on('messageCreate', async (message) => {
  if (!message.guild || message.author.bot) return;
  try {
    const cfg = await getGuildConfig(message.guild.id);
    if (isWhitelisted(cfg, message.author.id)) return;

    const forbidden = getForbiddenChannels(cfg);
    if (forbidden.includes(message.channel.id)) {
      await message.delete().catch(() => null);
      await message.member?.ban({
        reason: `Escribió en canal prohibido (#${message.channel.name}) — ${BRAND_NAME}`
      }).catch(() => null);
      return;
    }

    if (!cfg.antiRaidActive) return;

    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();
    const list = (spamTracker.get(key) || []).filter((ts) => now - ts <= 1000);
    list.push(now);
    spamTracker.set(key, list);

    const limit = cfg.antispamLimit || 10;
    if (list.length >= limit) {
      spamTracker.delete(key);
      await message.member?.ban({ reason: `Anti-Spam (${list.length} msg/s >= ${limit})` }).catch(() => null);
    }
  } catch (err) {
    console.error('[messageCreate]', err.message);
  }
});

client.on('interactionCreate', async (interaction) => {
  try {
    if (!interaction.guild) return;
    const cfg = await getGuildConfig(interaction.guild.id);

    if (interaction.isChatInputCommand()) {
      if (isBlacklisted(cfg, interaction.user.id)) {
        return safeReply(interaction, { content: t(cfg.language, 'blacklisted'), flags: MessageFlags.Ephemeral });
      }

      const name = interaction.commandName;

      if (name === 'active-system') {
        cfg.antiRaidActive = true;
        await cfg.save();
        return safeReply(interaction, { content: t(cfg.language, 'antiRaidOn'), flags: MessageFlags.Ephemeral });
      }

      if (name === 'disable-system') {
        cfg.antiRaidActive = false;
        await cfg.save();
        return safeReply(interaction, { content: t(cfg.language, 'antiRaidOff'), flags: MessageFlags.Ephemeral });
      }

      if (name === 'antispam') {
        const num = interaction.options.getInteger('number', true);
        cfg.antispamLimit = num;
        await cfg.save();
        return safeReply(interaction, { content: `Anti-Spam configurado en **${num}** mensajes por segundo.`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'forbidden-channel') {
        const targetChannel = interaction.options.getChannel('channel', true);
        const current = getForbiddenChannels(cfg);
        const idx = current.indexOf(targetChannel.id);

        if (idx >= 0) {
          current.splice(idx, 1);
          cfg.forbiddenChannels = current;
          cfg.markModified('forbiddenChannels');
          await cfg.save();
          return safeReply(interaction, {
            content: `${targetChannel} eliminado de los canales prohibidos.`,
            flags: MessageFlags.Ephemeral
          });
        }

        current.push(targetChannel.id);
        cfg.forbiddenChannels = current;
        cfg.markModified('forbiddenChannels');
        await cfg.save();
        return safeReply(interaction, {
          content: `${targetChannel} añadido como canal prohibido. Quien escriba ahí (y no esté en whitelist) será baneado.`,
          flags: MessageFlags.Ephemeral
        });
      }

      if (name === 'blacklist') {
        const target = interaction.options.getUser('user', true);
        const idx = cfg.blacklist.indexOf(target.id);
        if (idx >= 0) {
          cfg.blacklist.splice(idx, 1);
          await cfg.save();
          return safeReply(interaction, { content: `${target} eliminado de la blacklist.`, flags: MessageFlags.Ephemeral });
        }
        cfg.blacklist.push(target.id);
        await cfg.save();
        return safeReply(interaction, { content: `${target} añadido a la blacklist.`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'whitelist') {
        const target = interaction.options.getUser('user', true);
        const idx = cfg.whitelist.indexOf(target.id);
        if (idx >= 0) {
          cfg.whitelist.splice(idx, 1);
          await cfg.save();
          return safeReply(interaction, { content: `${target} eliminado de la whitelist.`, flags: MessageFlags.Ephemeral });
        }
        cfg.whitelist.push(target.id);
        await cfg.save();
        return safeReply(interaction, { content: `${target} añadido a la whitelist (inmortal ante kick, anti-spam, anti-nuke y forbidden-channel).`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'config') {
        const { limit, windowSec } = getAntiNukeChannelSettings(cfg);
        const forbiddenCount = getForbiddenChannels(cfg).length;

        const embed = new EmbedBuilder()
          .setTitle(`${BRAND_NAME} — Configuración`)
          .setColor(EMBED_COLOR)
          .addFields(
            { name: 'Anti-Raid', value: cfg.antiRaidActive ? 'Activo' : 'Inactivo', inline: true },
            { name: 'Estrictez', value: cfg.strictness, inline: true },
            { name: 'Idioma', value: cfg.language, inline: true },
            { name: 'Anti-Spam', value: `${cfg.antispamLimit} msg/s`, inline: true },
            { name: 'Anti-Nuke Canales', value: `${limit} acc. / ${windowSec}s`, inline: true },
            { name: 'Canales prohibidos', value: `${forbiddenCount}`, inline: true }
          );

        const row1 = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('cfg_strict_min').setLabel('Mínimo 🟩').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('cfg_strict_mild').setLabel('Leve 🟨').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('cfg_strict_strict').setLabel('Estricto 🟥').setStyle(ButtonStyle.Danger)
        );
        const row2 = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('cfg_lang_es').setLabel('Español 🇪🇸').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('cfg_lang_en').setLabel('English 🏴󠁧󠁢󠁥󠁮󠁧󠁿').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('cfg_lang_pl').setLabel('Polski 🇵🇱').setStyle(ButtonStyle.Primary)
        );
        const row3 = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('cfg_nuke_channels').setLabel('Anti-Nuke Canales').setStyle(ButtonStyle.Danger)
        );
        return safeReply(interaction, { embeds: [embed], components: [row1, row2, row3], flags: MessageFlags.Ephemeral });
      }

      if (name === 'verify') {
        const mode = interaction.options.getString('metodo', true);
        const title = interaction.options.getString('titulo') || 'Verificación — Security Raven';
        const description = interaction.options.getString('descripcion') || 'Pulsa el botón para verificar tu cuenta.';
        const buttonLabel = interaction.options.getString('boton') || 'Verificarme';

        const guild = interaction.guild;
        const verifiedRole = guild.roles.cache.find((r) => r.name === ROLES.VERIFIED)
          || await guild.roles.create({ name: ROLES.VERIFIED, color: 0x22c55e });
        const unverifiedRole = guild.roles.cache.find((r) => r.name === ROLES.UNVERIFIED)
          || await guild.roles.create({ name: ROLES.UNVERIFIED, color: 0xef4444 });

        const verifyChannel = guild.channels.cache.find((c) => c.name === CHANNELS.VERIFY)
          || await guild.channels.create({
            name: CHANNELS.VERIFY,
            type: ChannelType.GuildText,
            permissionOverwrites: [
              { id: guild.roles.everyone.id, allow: [PermissionsBitField.Flags.ViewChannel], deny: [PermissionsBitField.Flags.SendMessages] }
            ]
          });

        const unverifiedChat = guild.channels.cache.find((c) => c.name === CHANNELS.UNVERIFIED_CHAT)
          || await guild.channels.create({
            name: CHANNELS.UNVERIFIED_CHAT,
            type: ChannelType.GuildText,
            permissionOverwrites: [
              { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
              { id: unverifiedRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] },
              { id: verifiedRole.id, deny: [PermissionsBitField.Flags.ViewChannel] }
            ]
          });

        for (const ch of guild.channels.cache.values()) {
          if (ch.id === verifyChannel.id || ch.id === unverifiedChat.id) continue;
          if (ch.isTextBased() || ch.type === ChannelType.GuildVoice) {
            await ch.permissionOverwrites.edit(verifiedRole.id, { ViewChannel: true }).catch(() => null);
            await ch.permissionOverwrites.edit(unverifiedRole.id, { ViewChannel: false }).catch(() => null);
          }
        }

        cfg.verifyConfig = {
          title,
          description,
          mode,
          buttonLabel,
          channelId: verifyChannel.id,
          unverifiedChannelId: unverifiedChat.id,
          verifiedRoleId: verifiedRole.id,
          unverifiedRoleId: unverifiedRole.id
        };
        await cfg.save();

        const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor(EMBED_COLOR);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('verify_start').setLabel(buttonLabel).setStyle(ButtonStyle.Success)
        );
        await verifyChannel.send({ embeds: [embed], components: [row] });
        return safeReply(interaction, { content: `Verificación configurada en ${verifyChannel}.`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'ban') {
        const target = interaction.options.getUser('user', true);
        const reason = interaction.options.getString('razon') || 'Sin razón especificada';
        const tokenId = crypto.randomUUID().slice(0, 8);
        pendingBans.set(tokenId, { targetId: target.id, reason, staffId: interaction.user.id });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`ban_temp_${tokenId}`).setLabel('🟦 Temporalmente').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId(`ban_perm_${tokenId}`).setLabel('🟥 Permanentemente').setStyle(ButtonStyle.Danger)
        );
        return safeReply(interaction, {
          content: '¡Hola miembro del Staff!, ¿De que método quieres banear?',
          components: [row],
          flags: MessageFlags.Ephemeral
        });
      }

      if (name === 'warn') {
        const target = interaction.options.getUser('user', true);
        const reason = interaction.options.getString('razon', true);
        const state = await getMemberState(interaction.guild.id, target.id);
        state.warns += 1;
        await state.save();

        if (state.warns > 3) {
          state.warns = 0;
          await state.save();
          await applyTempBan(interaction.guild, target.id, 31536000, reason, target);
          return safeReply(interaction, { content: `${target} superó 3 warns y fue baneado por 1 año.`, flags: MessageFlags.Ephemeral });
        }

        await target.send(
          `## ⚠️ ¡Advertencia! ⚠️\nHas sido Warneado del _${interaction.guild.name}_ por esta razón:\n**${reason}**. Llevas ${state.warns}/3 advertencias, ¡Evita ser baneado!`
        ).catch(() => null);
        return safeReply(interaction, { content: `Advertencia enviada a ${target} (${state.warns}/3).`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'kick') {
        const target = interaction.options.getUser('user', true);
        const reason = interaction.options.getString('razon') || 'Sin razón especificada';
        if (isWhitelisted(cfg, target.id)) {
          return safeReply(interaction, { content: 'Ese usuario está en whitelist y es inmortal al kickeo del bot.', flags: MessageFlags.Ephemeral });
        }
        await target.send(
          `## 💨 Has sido expulsado 💨\nHas sido Expulsado del _${interaction.guild.name}_ por está razón:\n**${reason}**. Puedes devolverte al servidor, ¡Pero ten mucho cuidado con lo que haces!.`
        ).catch(() => null);
        await interaction.guild.members.kick(target.id, reason);
        return safeReply(interaction, { content: `${target} fue expulsado.`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'mute') {
        const target = interaction.options.getUser('user', true);
        const seconds = interaction.options.getInteger('time', true);
        const reason = interaction.options.getString('razon') || 'Mute temporal';
        const member = await interaction.guild.members.fetch(target.id).catch(() => null);
        if (!member) return safeReply(interaction, { content: 'Usuario no encontrado.', flags: MessageFlags.Ephemeral });
        await member.timeout(seconds * 1000, reason);
        return safeReply(interaction, { content: `${target} silenciado por ${seconds}s.`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'unban') {
        const oldUserId = interaction.options.getString('old_user', true).trim();
        const reason = interaction.options.getString('razon') || 'Desbaneado por staff';
        const userObj = await client.users.fetch(oldUserId).catch(() => null);
        await interaction.guild.members.unban(oldUserId, reason);
        await MemberState.findOneAndUpdate(
          { guildId: interaction.guild.id, userId: oldUserId },
          { $set: { tempBanUntil: null, tempBanReason: null } }
        ).catch(() => null);
        if (userObj) {
          await userObj.send(
            `## 🎊 ¡Has sido desbaneado! 🎊\nHas sido desbaneado del _${interaction.guild.name}_ por está razón:\n**${reason}**. Puedes devolverte al servidor y: ¡Evita volver a ser desbaneado!`
          ).catch(() => null);
        }
        return safeReply(interaction, { content: `Usuario ${oldUserId} desbaneado.`, flags: MessageFlags.Ephemeral });
      }

      if (name === 'saldo') {
        const state = await getMemberState(interaction.guild.id, interaction.user.id);
        return safeReply(interaction, { content: t(cfg.language, 'balance', state.beans), flags: MessageFlags.Ephemeral });
      }

      if (name === 'quiz') {
        const shuffled = [...QUIZ_BANK].sort(() => Math.random() - 0.5).slice(0, 8);
        const sessionId = `${interaction.guild.id}:${interaction.user.id}`;
        activeQuizzes.set(sessionId, { questions: shuffled, index: 0, correct: 0 });
        const q = shuffled[0];
        const row = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('quiz_answer')
            .setPlaceholder('Elige una respuesta')
            .addOptions(q.opts.map((opt, i) => ({ label: opt, value: String(i) })))
        );
        return safeReply(interaction, {
          content: `**Quiz (1/8):** ${q.q}`,
          components: [row],
          flags: MessageFlags.Ephemeral
        });
      }

      if (name === 'help') {
        const embed = new EmbedBuilder()
          .setTitle(`${BRAND_NAME} — Comandos`)
          .setColor(EMBED_COLOR)
          .setDescription(
            [
              '`/active-system` · `/disable-system` · `/verify`',
              '`/ban` · `/warn` · `/kick` · `/mute` · `/unban`',
              '`/blacklist` · `/whitelist` · `/config` · `/antispam`',
              '`/forbidden-channel` · `/quiz` · `/saldo` · `/help`'
            ].join('\n')
          );
        return safeReply(interaction, { embeds: [embed], flags: MessageFlags.Ephemeral });
      }
    }

    if (interaction.isButton()) {
      const id = interaction.customId;

      if (id === 'verify_start') {
        const mode = cfg.verifyConfig?.mode || 'manual';
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (mode === 'manual') {
          if (cfg.verifyConfig?.verifiedRoleId) await member.roles.add(cfg.verifyConfig.verifiedRoleId).catch(() => null);
          if (cfg.verifyConfig?.unverifiedRoleId) await member.roles.remove(cfg.verifyConfig.unverifiedRoleId).catch(() => null);
          return safeReply(interaction, { content: 'Verificación manual completada.', flags: MessageFlags.Ephemeral });
        }
        const code = String(Math.floor(100000 + Math.random() * 900000));
        verifyCodes.set(`${interaction.guild.id}:${interaction.user.id}`, code);
        const modal = new ModalBuilder().setCustomId('verify_code_modal').setTitle('Verificación por código');
        const input = new TextInputBuilder()
          .setCustomId('code_input')
          .setLabel(`Escribe este código: ${code}`)
          .setStyle(TextInputStyle.Short)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
      }

      if (id.startsWith('ban_perm_')) {
        const tokenId = id.replace('ban_perm_', '');
        const data = pendingBans.get(tokenId);
        if (!data) return safeReply(interaction, { content: 'Solicitud expirada.', flags: MessageFlags.Ephemeral });
        if (interaction.user.id !== data.staffId) {
          return safeReply(interaction, { content: 'Solo el miembro del Staff que inició este baneo puede confirmarlo.', flags: MessageFlags.Ephemeral });
        }
        await interaction.guild.members.ban(data.targetId, { reason: data.reason });
        pendingBans.delete(tokenId);
        return safeUpdate(interaction, { content: `Usuario <@${data.targetId}> baneado permanentemente.`, components: [] });
      }

      if (id.startsWith('ban_temp_')) {
        const tokenId = id.replace('ban_temp_', '');
        const data = pendingBans.get(tokenId);
        if (!data) return safeReply(interaction, { content: 'Solicitud expirada.', flags: MessageFlags.Ephemeral });
        if (interaction.user.id !== data.staffId) {
          return safeReply(interaction, { content: 'Solo el miembro del Staff que inició este baneo puede confirmarlo.', flags: MessageFlags.Ephemeral });
        }
        const modal = new ModalBuilder().setCustomId(`ban_temp_modal_${tokenId}`).setTitle('Baneo temporal');
        const input = new TextInputBuilder()
          .setCustomId('seconds_input')
          .setLabel('¿Cuánto tiempo va a estar Baneado? (en segundos)')
          .setPlaceholder('Ej: 60, 3600, 86400, 31536000')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
      }

      if (id === 'cfg_nuke_channels') {
        const { limit, windowSec } = getAntiNukeChannelSettings(cfg);
        const modal = new ModalBuilder()
          .setCustomId('cfg_nuke_channels_modal')
          .setTitle('Configurar Anti-Nuke Canales');

        const limitInput = new TextInputBuilder()
          .setCustomId('nuke_limit_input')
          .setLabel('Máximo de acciones (crear/borrar/editar)')
          .setValue(String(limit))
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const windowInput = new TextInputBuilder()
          .setCustomId('nuke_window_input')
          .setLabel('Ventana de tiempo en segundos (1 a 3)')
          .setValue(String(windowSec))
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(limitInput),
          new ActionRowBuilder().addComponents(windowInput)
        );
        return interaction.showModal(modal);
      }

      if (id.startsWith('cfg_strict_')) {
        cfg.strictness = id.replace('cfg_strict_', '');
        await cfg.save();
        return safeUpdate(interaction, { content: `Estrictez actualizada a **${cfg.strictness}**.`, components: [] });
      }

      if (id.startsWith('cfg_lang_')) {
        cfg.language = id.replace('cfg_lang_', '');
        await cfg.save();
        return safeUpdate(interaction, { content: `Idioma actualizado a **${cfg.language}**.`, components: [] });
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'quiz_answer') {
      const sessionId = `${interaction.guild.id}:${interaction.user.id}`;
      const session = activeQuizzes.get(sessionId);
      if (!session) return safeReply(interaction, { content: 'No tienes un quiz activo.', flags: MessageFlags.Ephemeral });

      const chosen = Number(interaction.values[0]);
      const current = session.questions[session.index];
      if (chosen === current.ans) session.correct += 1;
      session.index += 1;

      if (session.index >= session.questions.length) {
        activeQuizzes.delete(sessionId);
        const passed = session.correct === session.questions.length;
        if (passed) {
          const state = await getMemberState(interaction.guild.id, interaction.user.id);
          state.beans += QUIZ_REWARD_BEANS;
          state.lastQuizAt = new Date();
          await state.save();
          return safeUpdate(interaction, {
            content: `¡Completaste el quiz 8/8! Ganaste **+${QUIZ_REWARD_BEANS} Frijoles**.`,
            components: []
          });
        }
        return safeUpdate(interaction, {
          content: `Terminaste el quiz con **${session.correct}/8** aciertos. Necesitas 8/8 para ganar ${QUIZ_REWARD_BEANS} Frijoles.`,
          components: []
        });
      }

      const nextQ = session.questions[session.index];
      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('quiz_answer')
          .setPlaceholder('Elige una respuesta')
          .addOptions(nextQ.opts.map((opt, i) => ({ label: opt, value: String(i) })))
      );
      return safeUpdate(interaction, { content: `**Quiz (${session.index + 1}/8):** ${nextQ.q}`, components: [row] });
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId === 'verify_code_modal') {
        const key = `${interaction.guild.id}:${interaction.user.id}`;
        const expected = verifyCodes.get(key);
        const typed = interaction.fields.getTextInputValue('code_input').trim();
        if (!expected || typed !== expected) {
          return safeReply(interaction, { content: 'Código incorrecto. Intenta de nuevo.', flags: MessageFlags.Ephemeral });
        }
        verifyCodes.delete(key);
        const member = await interaction.guild.members.fetch(interaction.user.id);
        if (cfg.verifyConfig?.verifiedRoleId) await member.roles.add(cfg.verifyConfig.verifiedRoleId).catch(() => null);
        if (cfg.verifyConfig?.unverifiedRoleId) await member.roles.remove(cfg.verifyConfig.unverifiedRoleId).catch(() => null);
        return safeReply(interaction, { content: 'Verificación por código completada.', flags: MessageFlags.Ephemeral });
      }

      if (interaction.customId === 'cfg_nuke_channels_modal') {
        const limit = Number(interaction.fields.getTextInputValue('nuke_limit_input').trim());
        const windowSec = Number(interaction.fields.getTextInputValue('nuke_window_input').trim());

        if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
          return safeReply(interaction, {
            content: 'El máximo de acciones debe ser un número entero entre 1 y 20.',
            flags: MessageFlags.Ephemeral
          });
        }
        if (!Number.isInteger(windowSec) || windowSec < 1 || windowSec > 3) {
          return safeReply(interaction, {
            content: 'La ventana de tiempo debe ser un número entero entre 1 y 3 segundos.',
            flags: MessageFlags.Ephemeral
          });
        }

        cfg.channelNukeLimit = limit;
        cfg.channelNukeWindow = windowSec;
        await cfg.save();
        return safeReply(interaction, {
          content: `Anti-Nuke de canales actualizado: **${limit}** acciones en **${windowSec}s**.`,
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.customId.startsWith('ban_temp_modal_')) {
        const tokenId = interaction.customId.replace('ban_temp_modal_', '');
        const data = pendingBans.get(tokenId);
        if (!data) return safeReply(interaction, { content: 'Solicitud expirada.', flags: MessageFlags.Ephemeral });
        if (interaction.user.id !== data.staffId) {
          return safeReply(interaction, { content: 'Solo el miembro del Staff que inició este baneo puede confirmarlo.', flags: MessageFlags.Ephemeral });
        }
        const seconds = Number(interaction.fields.getTextInputValue('seconds_input').trim());
        if (!Number.isFinite(seconds) || seconds <= 0) {
          return safeReply(interaction, { content: 'Ingresa un número válido de segundos.', flags: MessageFlags.Ephemeral });
        }
        await applyTempBan(interaction.guild, data.targetId, seconds, data.reason);
        pendingBans.delete(tokenId);
        return safeReply(interaction, { content: `Usuario <@${data.targetId}> baneado por ${seconds} segundos.`, flags: MessageFlags.Ephemeral });
      }
    }
  } catch (err) {
    console.error('[interactionCreate]', err);
    await safeReply(interaction, { content: 'Ocurrió un error al procesar la interacción.', flags: MessageFlags.Ephemeral });
  }
});

client.on('error', (err) => console.error('[ClientError]', err.message));
process.on('unhandledRejection', (err) => console.error('[UnhandledRejection]', err));

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Falta DISCORD_TOKEN en las variables de entorno.');
  process.exit(1);
}
client.login(token);
