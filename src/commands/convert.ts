import { ApplicationIntegrationType, EmbedBuilder, InteractionContextType, MessageFlags, SlashCommandBuilder, type Attachment, type SlashCommandOptionsOnlyBuilder } from "discord.js";
import { convertRemoteFiles } from "../convert/remote.js";
import { helpText } from "../convert/reply.js";
import { DEFAULT_WINDOW, parseWindow } from "../convert/screen.js";
import { UserError } from "../lib/api.js";
import type { Command } from "../lib/command.js";
import { COLOR, FOOTER } from "../lib/embed.js";

const FILE_OPTIONS = ["file1", "file2", "file3", "file4", "file5"];

let builder: SlashCommandOptionsOnlyBuilder = new SlashCommandBuilder()
  .setName("convert")
  .setDescription("Convert configs from other SkyBlock mods to a GSM config")
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
  .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel);
for (const [index, name] of FILE_OPTIONS.entries()) {
  builder = builder.addAttachmentOption((o) =>
    o.setName(name).setDescription(index === 0 ? "A config file or a zip of a mod's config folder (leave empty for help)" : "Another config file"),
  );
}
builder = builder.addStringOption((o) => o.setName("screen").setDescription("Window size and GUI scale for HUD positions, like 1920x1080 gui 2").setMaxLength(40));

export const convertCommand: Command = {
  data: builder,
  async run(i) {
    const files = FILE_OPTIONS.map((name) => i.options.getAttachment(name)).filter((a): a is Attachment => !!a);
    if (!files.length) {
      await i.reply({ content: helpText(), flags: MessageFlags.Ephemeral });
      return;
    }
    const screen = i.options.getString("screen");
    const window = screen ? parseWindow(screen) : DEFAULT_WINDOW;
    if (!window) throw new UserError("Write the screen option like `1920x1080 gui 2`.");
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const reply = await convertRemoteFiles(files.map((a) => ({ name: a.name, size: a.size, url: a.url })), window);
    await i.editReply({
      content: reply.content,
      files: reply.files,
      embeds: reply.embeds.map((e) => new EmbedBuilder().setColor(COLOR).setTitle(e.title).setDescription(e.description).addFields(e.fields).setFooter({ text: FOOTER })),
    });
  },
};
