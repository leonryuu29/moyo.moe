// Write Ogg pages around synthesized 20 ms Opus silence packets.
export function makeRadioAudio() {
	const pages = [];
	function page(flags, samples, packets) {
		const header = Buffer.alloc(27 + packets.length);
		header.write('OggS');
		header[5] = flags;
		header.writeBigUInt64LE(BigInt(samples), 6);
		header.writeUInt32LE(1, 14);
		header.writeUInt32LE(pages.length, 18);
		header[26] = packets.length;
		packets.forEach((packet, i) => { header[27 + i] = packet.length; });
		const data = Buffer.concat([header, ...packets]);
		let crc = 0;
		for (const byte of data) {
			crc ^= byte << 24;
			for (let bit = 0; bit < 8; bit++) crc = (crc << 1) ^ (crc < 0 ? 0x04c11db7 : 0);
		}
		data.writeUInt32LE(crc >>> 0, 22);
		pages.push(data);
	}
	const head = Buffer.alloc(19);
	head.write('OpusHead');
	head[8] = head[9] = 1;
	head.writeUInt32LE(48000, 12);
	const tags = Buffer.alloc(16);
	tags.write('OpusTags');
	page(2, 0, [head]);
	page(0, 0, [tags]);
	const silence = Array(50).fill(Buffer.from([0xf8, 0xff, 0xfe]));
	for (let second = 1; second <= 6; second++) page(second === 6 ? 4 : 0, 48000 * second, silence);
	return Buffer.concat(pages);
}
