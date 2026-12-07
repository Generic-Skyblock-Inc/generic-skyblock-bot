import {
  ActionRowBuilder,
  ApplicationIntegrationType,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  FileUploadBuilder,
  InteractionContextType,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Attachment,
  type SlashCommandOptionsOnlyBuilder,
} from "discord.js";
import { homePage, isSourceId, modChoices, modPage, type Page } from "../convert/guide.js";
import { convertRemoteFiles } from "../convert/remote.js";
import { DEFAULT_WINDOW, parseWindow } from "../convert/screen.js";
import type { Command, Payload } from "../lib/command.js";
import { COLOR, FOOTER } from "../lib/embed.js";

const FILE_OPTIONS = ["file1", "file2", "file3", "file4", "file5"];
const MAX_MODAL_FILES = 10;
const WINDOW_EXAMPLE = "1920x1080 gui 2";

function embed(page: Page): EmbedBuilder {
  const built = new EmbedBuilder().setColor(COLOR).setTitle(page.title).setDescription(page.description).setFooter({ text: FOOTER });
  return page.fields.length ? built.addFields(page.fields) : built;
}

function modMenu(current?: string): ActionRowBuilder<StringSelectMenuBuilder> {
  const menu = new StringSelectMenuBuilder()
    .setCustomId("convert:mod")
    .setPlaceholder("Pick the mod you are coming from")
    .addOptions(modChoices().map((c) => ({ label: c.label, description: c.description, value: c.id, default: c.id === current })));
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
}

function guideView(modId?: string): Payload {
  const uploadButton = new ButtonBuilder().setCustomId("convert:upload").setLabel("Upload Files").setStyle(ButtonStyle.Primary);
  if (!isSourceId(modId)) {
    return { embeds: [embed(homePage())], components: [modMenu(), new ActionRowBuilder<ButtonBuilder>().addComponents(uploadButton)] };
  }
  const backButton = new ButtonBuilder().setCustomId("convert:home").setLabel("Back").setStyle(ButtonStyle.Secondary);
  return { embeds: [embed(modPage(modId))], components: [modMenu(modId), new ActionRowBuilder<ButtonBuilder>().addComponents(uploadButton, backButton)] };
}

function uploadModal(): ModalBuilder {
  const files = new FileUploadBuilder().setCustomId("files").setMinValues(1).setMaxValues(MAX_MODAL_FILES).setRequired(true);
  const window = new TextInputBuilder().setCustomId("window").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(40).setPlaceholder(WINDOW_EXAMPLE);
  return new ModalBuilder()
    .setCustomId("convert:files")
    .setTitle("Upload your config files")
    .addLabelComponents(
      new LabelBuilder().setLabel("Config files").setDescription("The files from the guide, or a zip. Files from several mods are fine.").setFileUploadComponent(files),
      new LabelBuilder()
        .setLabel("Window size and GUI scale (optional)")
        .setDescription("Only for HUD positions. Leave empty if you play at 1920x1080 with GUI scale 2.")
        .setTextInputComponent(window),
    );
}

async function converted(files: Attachment[], windowInput: string | null) {
  const typed = windowInput?.trim() ?? "";
  const parsed = typed ? parseWindow(typed) : DEFAULT_WINDOW;
  const reply = await convertRemoteFiles(
    files.map((a) => ({ name: a.name, size: a.size, url: a.url })),
    parsed ?? DEFAULT_WINDOW,
    parsed ? {} : { unreadableWindow: typed },
  );
  return { content: reply.content, files: reply.files, embeds: reply.embeds.map(embed) };
}

let builder: SlashCommandOptionsOnlyBuilder = new SlashCommandBuilder()
  .setName("convert")
  .setDescription("Move your config from another SkyBlock mod to GSM, with a step by step guide")
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
  .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel);
for (const [index, name] of FILE_OPTIONS.entries()) {
  builder = builder.addAttachmentOption((o) =>
    o.setName(name).setDescription(index === 0 ? "Skip the guide: a config file or a zip of a mod's config folder" : "Another config file"),
  );
}
builder = builder.addStringOption((o) => o.setName("screen").setDescription(`Window size and GUI scale for HUD positions, like ${WINDOW_EXAMPLE}`).setMaxLength(40));

export const convertCommand: Command = {
  data: builder,
  async run(i) {
    const files = FILE_OPTIONS.map((name) => i.options.getAttachment(name)).filter((a): a is Attachment => !!a);
    if (!files.length) {
      await i.reply({ ...guideView(), flags: MessageFlags.Ephemeral });
      return;
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    await i.editReply(await converted(files, i.options.getString("screen")));
  },
  async component(i, [action]) {
    if (action === "start") await i.reply({ ...guideView(), flags: MessageFlags.Ephemeral });
    else if (action === "home") await i.update(guideView());
    else if (action === "mod" && i.isStringSelectMenu()) await i.update(guideView(i.values[0]));
    else if (action === "upload") await i.showModal(uploadModal());
  },
  async modal(i, [action]) {
    if (action !== "files") return;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const files = [...i.fields.getUploadedFiles("files", true).values()];
    await i.editReply(await converted(files, i.fields.getTextInputValue("window")));
  },
};

export const convertPanelCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("convert-panel")
    .setDescription("Post a Convert My Config button in this channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
    .setContexts(InteractionContextType.Guild),
  async run(i) {
    const page: Page = {
      title: "Move Your Config to GSM",
      description: [
        "Coming from SkyHanni, Skyblocker, Odin or another SkyBlock mod? Bring your settings, HUD positions, shortcuts and hotkeys with you.",
        "Press the button and you are walked through it: which files to grab, where they are and how to load the result. Only you see it.",
      ].join("\n"),
      fields: [],
    };
    const start = new ButtonBuilder().setCustomId("convert:start").setLabel("Convert My Config").setStyle(ButtonStyle.Primary);
    await i.reply({ embeds: [embed(page)], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(start)] });
  },
};
