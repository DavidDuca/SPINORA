import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let rs: MongoMemoryReplSet;
export async function startDb() {
  rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(rs.getUri());
  await mongoose.syncIndexes?.();
}
export async function stopDb() {
  await mongoose.disconnect();
  await rs.stop();
}
export async function resetDb() {
  await mongoose.connection.db!.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
}
