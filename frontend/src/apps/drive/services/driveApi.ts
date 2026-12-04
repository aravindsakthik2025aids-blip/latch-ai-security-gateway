import { latchApi } from "../../../services/api";

export const driveApi = {
  listDocuments: (params?: { category?: string; search?: string }) => latchApi.getDrive(params),
  readDocumentViaGateway: (filename: string, objective?: string) =>
    latchApi.readDriveFile(filename, objective),
};
