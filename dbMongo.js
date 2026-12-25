const mongoose = require('mongoose');

let isConnected = false;

const guildConfigSchema = new mongoose.Schema({
  guildId: { type: String, required: true, unique: true },
  antiRaidActive: { type: Boolean, default: false },
  strictness: { type: String, enum: ['min', 'mild', 'strict'], default: 'mild' },
  language: { type: String, enum: ['es', 'en', 'pl'], default: 'es' },
  antispamLimit: { type: Number, default: 10, min: 7, max: 15 },
  channelNukeLimit: { type: Number, default: 3, min: 1, max: 20 },
  channelNukeWindow: { type: Number, default: 3, min: 1, max: 3 },
  forbiddenChannels: { type: [String], default: [] },
  verifyConfig: {
    title: { type: String, default: 'Verificación — Security Raven' },
    description: { type: String, default: 'Verifica tu cuenta para entrar al servidor.' },
    mode: { type: String, enum: ['manual', 'code'], default: 'manual' },
    buttonLabel: { type: String, default: 'Verificarme' },
    channelId: { type: String, default: null },
    unverifiedChannelId: { type: String, default: null },
    verifiedRoleId: { type: String, default: null },
    unverifiedRoleId: { type: String, default: null }
  },
  whitelist: { type: [String], default: [] },
  blacklist: { type: [String], default: [] }
});

const memberStateSchema = new mongoose.Schema({
  guildId: { type: String, required: true },
  userId: { type: String, required: true },
  warns: { type: Number, default: 0 },
  beans: { type: Number, default: 0 },
  tempBanUntil: { type: Date, default: null },
  tempBanReason: { type: String, default: null },
  lastQuizAt: { type: Date, default: null }
});

memberStateSchema.index({ guildId: 1, userId: 1 }, { unique: true });

const GuildConfig = mongoose.models.GuildConfig || mongoose.model('GuildConfig', guildConfigSchema);
const MemberState = mongoose.models.MemberState || mongoose.model('MemberState', memberStateSchema);

async function connectMongo() {
  if (isConnected) return;
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('Falta MONGO_URI en las variables de entorno.');
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  isConnected = true;
}

async function getGuildConfig(guildId) {
  await connectMongo();
  return GuildConfig.findOneAndUpdate(
    { guildId },
    { $setOnInsert: { guildId } },
    { upsert: true, new: true }
  );
}

async function getMemberState(guildId, userId) {
  await connectMongo();
  return MemberState.findOneAndUpdate(
    { guildId, userId },
    { $setOnInsert: { guildId, userId } },
    { upsert: true, new: true }
  );
}

module.exports = {
  connectMongo,
  getGuildConfig,
  getMemberState,
  GuildConfig,
  MemberState
};
