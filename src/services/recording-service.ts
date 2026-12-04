import { EndBehaviorType, VoiceReceiver } from '@discordjs/voice';
import { OpusEncoder } from '@discordjs/opus';
import { User } from 'discord.js';
import { Transform, pipeline } from 'node:stream';

import {
    createWriteStream,
    promises as fs,
} from 'node:fs';

export default class RecordingService {
    private SAMPLE_RATE = 48_000;
    private CHANNELS = 1;
    private BITS_PER_SAMPLE = 16;

    // Dictionary in the form of guildId: [userIds]
    private recordableUsers: Map<string, Set<string>> = new Map<string, Set<string>>();

    // Tracks active recording pipelines.
    private activeRecordings: Set<string> = new Set<string>();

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

    createListeningStream(receiver: VoiceReceiver, guildId: string, user: User) {
        if (!this.recordableUserExists(guildId, user.id)) {
            // User has not permitted recording so we won't do anything
            return;
        }

        const recordingKey = `${guildId}:${user.id}`;

        // Prevent overlapping recordings.
        if (this.activeRecordings.has(recordingKey)) {
            console.log(`Already recording user ${user.id}`);
            return;
        }

        // Set immediately, before creating the pipeline.
        this.activeRecordings.add(recordingKey);

        const opusStream = receiver.subscribe(user.id, {
            end: {
                behavior: EndBehaviorType.AfterSilence,
                duration: 1000,
            },
        });

        // @discordjs/opus exposes decoding through OpusEncoder.
        const decoder = new OpusEncoder(this.SAMPLE_RATE, 2);

        // Convert incoming Opus packets into mono PCM.
        const pcmStream = new Transform({
            transform(packet, _encoding, callback) {
                try {
                    // Support both older Buffer packets and newer AudioPacket objects.
                    const opusPacket = Buffer.isBuffer(packet)
                        ? packet
                        : packet.payload;

                    const stereoPcm = decoder.decode(opusPacket);

                    // Downmix stereo signed 16-bit PCM to mono.
                    const samples = stereoPcm.length / 4;
                    const monoPcm = Buffer.allocUnsafe(samples * 2);

                    for (let i = 0; i < samples; i++) {
                        const left = stereoPcm.readInt16LE(i * 4);
                        const right = stereoPcm.readInt16LE(i * 4 + 2);

                        monoPcm.writeInt16LE(
                            Math.round((left + right) / 2),
                            i * 2,
                        );
                    }

                    callback(null, monoPcm);
                } catch (error) {
                    callback(error as Error);
                }
            },
        });

        const filename = `./recordings/${Date.now()}-${this.getDisplayName(user)}.wav`;
        const out = createWriteStream(filename);

        // Reserve space for the WAV header.
        out.write(this.createWavHeader(0));

        console.log(`👂 Started recording ${filename}`);

        pipeline(opusStream, pcmStream, out, async (err) => {
            try {
                if (err) {
                    console.warn(`❌ Error recording ${filename}: ${err.message}`);
                    return;
                }

                const handle = await fs.open(filename, 'r+');

                try {
                    const stats = await handle.stat();
                    await handle.write(this.createWavHeader(stats.size - 44), 0);
                } finally {
                    await handle.close();
                }

                console.log(`✅ Recorded ${filename}`);
            } catch (error) {
                console.warn(`❌ Failed to finalize WAV: ${error}`);
            } finally {
                // Always release the recording lock.
                this.activeRecordings.delete(recordingKey);
            }
        });
    }

    private recordableUserExists(guildId: string, userId: string): boolean {
        return this.recordableUsers.get(guildId)?.has(userId) ?? false;
    }

    private getDisplayName(user: User) {
        return (user.username ?? user.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    }

    // Creates a standard 44-byte PCM WAV header.
    private createWavHeader(dataSize: number): Buffer {
        const header = Buffer.alloc(44);

        header.write('RIFF', 0);
        header.writeUInt32LE(36 + dataSize, 4);
        header.write('WAVE', 8);

        header.write('fmt ', 12);
        header.writeUInt32LE(16, 16);
        header.writeUInt16LE(1, 20); // PCM format
        header.writeUInt16LE(this.CHANNELS, 22);
        header.writeUInt32LE(this.SAMPLE_RATE, 24);

        const byteRate = this.SAMPLE_RATE * this.CHANNELS * this.BITS_PER_SAMPLE / 8;

        header.writeUInt32LE(byteRate, 28);
        header.writeUInt16LE(this.CHANNELS * this.BITS_PER_SAMPLE / 8, 32);
        header.writeUInt16LE(this.BITS_PER_SAMPLE, 34);

        header.write('data', 36);
        header.writeUInt32LE(dataSize, 40);

        return header;
    }
}
