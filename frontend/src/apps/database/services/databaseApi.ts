import { latchApi } from "../../../services/api";

export const databaseApi = {
  searchRecords: (payload: Parameters<typeof latchApi.searchDatabase>[0]) => latchApi.searchDatabase(payload),
  readRecord: (payload: Parameters<typeof latchApi.readDatabaseRecord>[0]) => latchApi.readDatabaseRecord(payload),
};
