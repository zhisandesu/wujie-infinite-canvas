import fs from 'node:fs';import sharp from 'sharp';
const image=await sharp('public/app-icon.png').resize(256,256).png().toBuffer();const head=Buffer.alloc(22);head.writeUInt16LE(1,2);head.writeUInt16LE(1,4);head.writeUInt16LE(1,10);head.writeUInt16LE(32,12);head.writeUInt32LE(image.length,14);head.writeUInt32LE(22,18);fs.writeFileSync('public/app-icon.ico',Buffer.concat([head,image]));
