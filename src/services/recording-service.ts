import {
    EndBehaviorType,
    VoiceReceiver,
    AudioPlayer,
    createAudioResource,
    StreamType,
} from '@discordjs/voice';

import { PassThrough } from 'node:stream';

export default class RecordingService {
    // Dictionary in the form of guildId: [userIds]
    private recordableUsers: Map<string, Set<string>> = new Map();

    // Prevent overlapping recordings per guild/user.
    private activeRecordings: Set<string> = new Set();

    addRecordableUser(guildId: string, userId: string) {
        if (!this.recordableUsers.has(guildId)) {
            this.recordableUsers.set(guildId, new Set<string>());
        }

        this.recordableUsers.get(guildId)?.add(userId);
    }

    clearRecordableUsersByGuildId(guildId: string) {
        this.recordableUsers.delete(guildId);
    }

    removeRecordableUser(guildId: string, userId: string) {
        this.recordableUsers.get(guildId)?.delete(userId);
    }

    createListeningStream(receiver: VoiceReceiver, guildId: string, userId: string, player: AudioPlayer) {
        if (!this.recordableUserExists(guildId, userId)) {
            // User has not permitted recording so we won't do anything
            return;
        }

        const recordingKey = `${guildId}:${userId}`;

        if (this.activeRecordings.has(recordingKey)) {
            // Prevent overlapping recordings.
            return;
        }

        this.activeRecordings.add(recordingKey);

        const opusStream = receiver.subscribe(userId, {
            end: {
                behavior: EndBehaviorType.AfterSilence,
                duration: 1000,
            },
        });

        const opusPackets: Buffer[] = [];

        opusStream.on('data', (packet) => {
            const opusPacket = Buffer.isBuffer(packet)
                ? packet
                : packet.payload;

            opusPackets.push(opusPacket);
        });

        opusStream.on('end', () => {
            this.activeRecordings.delete(recordingKey);
            const playbackStream = new PassThrough();

            const resource = createAudioResource(playbackStream, {
                inputType: StreamType.Opus,
            });

            // Start playback through the connected voice connection.
            player.play(resource);

            for (const packet of opusPackets) {
                playbackStream.write(packet);
            }

            playbackStream.end();
        });

        opusStream.on('error', (error) => {
            this.activeRecordings.delete(recordingKey);
            console.warn(`Error receiving ${userId}:`, error);
        });

        opusStream.on('close', () => {
            this.activeRecordings.delete(recordingKey);
        });
    }

    private recordableUserExists(guildId: string, userId: string): boolean {
        return this.recordableUsers.get(guildId)?.has(userId) ?? false;
    }
}
