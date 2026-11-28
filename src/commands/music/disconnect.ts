import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { getVoiceConnection } from '@discordjs/voice';
import RecordingService from '../../services/recording-service';

export default {
    data: new SlashCommandBuilder()
        .setName('disconnect')
        .setDescription('Disconnect from the current voice channel'),

    async execute(interaction: ChatInputCommandInteraction, _: RecordingService) {
        try {
            await interaction.deferReply();

            const guildId = interaction.guildId!;

            const voiceConnection = getVoiceConnection(guildId);

            if (voiceConnection) {
                voiceConnection.destroy();
            }

            await interaction.editReply('Sayonara, losers');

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
