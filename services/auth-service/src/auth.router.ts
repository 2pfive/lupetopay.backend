import { Router } from "express";
import { AuthControllers } from "./auth.controller";
import { apiKeyController } from "./api-keys/controller";

const router = Router()
const controller = new AuthControllers()

// routes adminstrateurs 
router.post('/admin/register', controller.createAdminController)
router.post('/admin/login', controller.loginController)
router.post('/admin/refresh', controller.refreshTokenController)
router.post("/admin/refresh-access", controller.refreshAccessTokenController)
router.patch("/admin/status", controller.updateAdminStatusController)
router.get('/admin/me', controller.getCurrentUser)
router.get('/admin/workspace', controller.getAllWorkspaces)
router.get('/admin/workspace/:workspace_id', controller.getWorkspaceById)
router.delete('/admin/workspace/:workspace_id', controller.deleteWorkspace)


// routes client API
router.post("/client/register", controller.createClientController)
router.post("/client/login", controller.loginClientController)
router.post("/client/google", controller.loginWithGoogleController)
router.patch("/client/status", controller.updateClientStatusController)
router.get('/client/me', controller.getCurrentUser)
router.post('/client/workspace', controller.createWorkspace)
router.post('/client/workspace/with-members', controller.createWorkspaceWithMembers)
router.post('/client/workspace/member', controller.addUserToWorkspace)
router.get('/client/workspace/:workspace_id/invitations', controller.getWorkspaceInvitations)
router.get('/client/workspace/owner/:account_id', controller.getWorkspaceByOwnerId)
router.get('/client/workspace/:workspace_id', controller.getWorkspaceById)
router.delete('/client/workspace/:workspace_id/member/:account_id', controller.removeUserFromWorkspace)
router.get('/client/verify/:account_id', controller.clientExistsController)
router.post('/client/wokspace/invitation', controller.inviteMemberToWorkspace)

// gestion des mots de passe (admin/client)
router.patch("/change-password", controller.changePasswordController);
router.post("/reset-password", controller.resetPasswordController);
router.patch("/force-change-password", controller.forceChangeTemporaryPasswordController);


// API KEYS

router.post('/api-keys', apiKeyController.createApiKeys)
router.post('/api-keys/verify', apiKeyController.verifyApiKey)
router.patch('/api-keys/:id/revoke', apiKeyController.revokeApiKey)
router.delete('/api-keys/:id', apiKeyController.deleteApiKey)
router.get('/api-keys/app/:application_id', apiKeyController.getApiKeysFromApp)


// Invitations Workspace


export default router
