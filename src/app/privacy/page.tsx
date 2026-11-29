import LegalPage from '@/components/LegalPage';

export const metadata = {
  title: 'Privacy Policy | Exousia & Co.',
  description: 'How Exousia & Co. collects, uses, and protects information when you use our website, shop, or request an Event Scents booking.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      eyebrow="Your information"
      title="Privacy Policy"
      intro="This policy explains how Exousia & Co. handles information when you visit our website, place an order, create an account, submit a review, or send an Event Scents booking inquiry."
      sections={[
        {
          title: 'Information we collect',
          content: <>
            <p>Depending on how you use the website, we may collect your name, email address, phone number, delivery address, account details, order items and totals, payment method and reference, and any payment proof you choose to upload. For an Event Scents inquiry, we may also collect event type, date and time, guest estimate, venue and address, budget or package preference, and details you include in your request.</p>
            <p>If you submit a review or contact us, we receive the information and content you choose to provide. We do not ask you to send card PINs, passwords, or full banking credentials.</p>
          </>,
        },
        {
          title: 'How we use information',
          content: <p>We use information to process and confirm orders, verify payments, arrange delivery, respond to booking inquiries, provide account and order support, manage reviews, prevent misuse, and operate and improve the website. We may use limited, de-identified business information with automated tools to prepare internal summaries or marketing drafts; staff review content before it is approved for publication.</p>,
        },
        {
          title: 'Storage and service providers',
          content: <p>Information may be stored or processed by service providers that help us run the website and fulfill requests, including our database, authentication and file-storage provider, hosting provider, and email delivery provider. If social publishing features are enabled, content you approve for publication is sent to the social platform you selected. These providers process information under their own terms and privacy policies.</p>,
        },
        {
          title: 'Browser storage and account data',
          content: <p>The website may use browser storage, such as local storage, to keep your cart, saved profile details, and certain site activity available on your device. Account and order information may also be stored in our hosted systems. You can clear local browser storage through your browser settings; doing so may remove saved cart or profile information from that device.</p>,
        },
        {
          title: 'Sharing and retention',
          content: <p>We share information only as needed with service providers, delivery or fulfillment partners, payment channels you use, or authorities when required by law. We retain information for as long as reasonably needed to complete the purposes described here, resolve issues, and meet applicable recordkeeping requirements, then delete or de-identify it when appropriate.</p>,
        },
        {
          title: 'Your choices and requests',
          content: <p>You may contact us to request access to, correction of, or deletion of personal information, or to ask a question about its use. We may need to verify your identity and may retain information where the law or legitimate order records require it. You can also choose not to provide optional information, though some orders or booking requests may then be difficult to process.</p>,
        },
        {
          title: 'Security and changes',
          content: <p>We use reasonable safeguards designed to protect information, but no website or transmission method can be guaranteed completely secure. We may update this policy as our services change. The latest version and effective date will be posted on this page.</p>,
        },
      ]}
    />
  );
}
