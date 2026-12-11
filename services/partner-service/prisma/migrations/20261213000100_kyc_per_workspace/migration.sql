-- Un compte peut posséder plusieurs workspaces : un profil marchand (et son KYC) par workspace.
DROP INDEX "ProfilMerchant_client_api_id_key";
CREATE INDEX "ProfilMerchant_client_api_id_idx" ON "ProfilMerchant"("client_api_id");
