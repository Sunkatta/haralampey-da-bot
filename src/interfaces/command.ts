import { ChatInputCommandInteraction } from "discord.js";
import RecordingService from "../services/recording-service";

export interface Command {
    data: {
        name: string;
    };
    execute: (interaction: ChatInputCommandInteraction, recordingService: RecordingService) => Promise<void>;
}
