import { getVoiceConnection } from "@discordjs/voice";
import { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import RecordingService from "../../services/recording-service";

export default {
    data: new SlashCommandBuilder()
        .setName('record')
        .setDescription('Haralampey will start paying attention to what you are saying'),

    async execute(interaction: ChatInputCommandInteraction, recordingService: RecordingService) {
        try {
            const connection = getVoiceConnection(interaction.guildId!);

            if (!connection) {
                await interaction.reply('Join a voice channel and then try that again!');
                return;
            }

            recordingService.addRecordableUser(interaction.guildId!, interaction.user.id);

            await interaction.reply(`Tuning in to the big beautiful voice of \`${interaction.user.displayName}\`...`);
        } catch (error) {
            console.error(error);

            if (interaction.deferred || interaction.replied) {
                await interaction.editReply(
                    'Something went wrong...'
                );
            } else {
                await interaction.reply(
                    'Something went wrong...'
                );
            }
        }
    }
};
