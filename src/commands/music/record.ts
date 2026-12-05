import { getVoiceConnection } from "@discordjs/voice";
import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder } from "discord.js";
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

            await interaction.reply({ content: `Haralampey is now listening to your big beautiful voice...`, flags: MessageFlags.Ephemeral });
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
