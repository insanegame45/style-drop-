/* StyleDrop production configuration.
   Replace the placeholders before deployment. Never put a WhatsApp API access token here.
*/
window.STYLEDROP_CONFIG = {
  // Google OAuth Web Client ID from Google Cloud Console.
  googleClientId: "YOUR_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com",

  // Ghana admin WhatsApp number, digits only, country code included.
  adminWhatsApp: "233257053921",

  // Optional secure server endpoint for automatic WhatsApp Business Cloud API delivery.
  // Example: "https://your-domain.example/api/whatsapp-order"
  whatsappApiEndpoint: ""
};
