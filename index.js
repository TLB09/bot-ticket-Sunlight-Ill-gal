require('dotenv').config();
const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');

const prefix = process.env.PREFIX || '!';
const supportRoleIds = process.env.SUPPORT_ROLE_IDS.split(',');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: ['CHANNEL'],
});

client.once('ready', () => {
  console.log(`✅ Connecté en tant que ${client.user.tag}`);
});

// --- Création automatique du ticket via MP ---
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Si message dans un serveur => vérifier commande
  if (message.guild) return handleGuildMessage(message);

  // Sinon, c’est un MP
  const guild = await client.guilds.fetch(process.env.GUILD_ID);
  const member = await guild.members.fetch(message.author.id).catch(() => null);

  if (!member) {
    return message.reply("Tu dois être sur le serveur pour ouvrir un ticket.");
  }

  // Vérifie si un ticket existe déjà
  const existingChannel = guild.channels.cache.find(
    (c) => c.name === `ticket-${message.author.id}`
  );
  if (existingChannel) {
    await existingChannel.send(`📩 Nouveau message de ${message.author.tag} :\n> ${message.content}`);
    return message.reply("Ton message a été ajouté à ton ticket existant !");
  }

  // Crée un salon de ticket
  const channel = await guild.channels.create({
    name: `ticket-${message.author.id}`,
    type: ChannelType.GuildText,
    parent: process.env.CATEGORY_ID || null,
    topic: `Ticket de ${message.author.tag} (${message.author.id})`,
    permissionOverwrites: [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: message.author.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
      ...supportRoleIds.map((id) => ({
        id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      })),
    ],
  });

  await channel.send(
    `🎫 Ticket ouvert par <@${message.author.id}> !\nMessage initial :\n> ${message.content}`
  );
  await message.reply("✅ Ton message a bien été reçu ! Un ticket a été créé sur le serveur.");
});

// --- Commandes !close et !r ---
async function handleGuildMessage(message) {
  if (!message.content.startsWith(prefix)) return;
  if (message.author.bot) return;

  const args = message.content.slice(prefix.length).trim().split(/\s+/);
  const cmd = args.shift().toLowerCase();

  // Vérifie si c’est dans un ticket
  if (!message.channel.name.startsWith('ticket-')) return;

  // Vérifie si l’utilisateur a un rôle support
  const isStaff = message.member.roles.cache.some((role) =>
    supportRoleIds.includes(role.id)
  );
  if (!isStaff) return message.reply("🚫 Tu n’as pas la permission d’utiliser cette commande ici.");

  // --- !close ---
  if (cmd === 'close') {
    await message.channel.send("🔒 Fermeture du ticket dans 5 secondes...");
    setTimeout(async () => {
      await message.channel.delete().catch(() => null);
    }, 5000);
  }

  // --- !r <message> ---
  else if (cmd === 'r') {
    const replyMsg = args.join(' ');
    if (!replyMsg) return message.reply("Utilisation : `!r <message>`");

    const userId = message.channel.name.replace('ticket-', '');
    try {
      const user = await client.users.fetch(userId);
      await user.send(`💬 Réponse du support :\n> ${replyMsg}`);
      await message.reply("✅ Message envoyé à l’utilisateur.");
    } catch (err) {
      console.error(err);
      message.reply("❌ Impossible d’envoyer le message à l’utilisateur (il m’a peut-être bloqué).");
    }
  }

  else {
    message.reply(`Commande inconnue. Utilise \`${prefix}close\` ou \`${prefix}r <message>\`.`);
  }
}

client.login(process.env.DISCORD_TOKEN);
