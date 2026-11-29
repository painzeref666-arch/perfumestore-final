import LegalPage from '@/components/LegalPage';

export const metadata = {
  title: 'Terms of Service | Exousia & Co.',
  description: 'Terms for shopping with Exousia & Co. and submitting Event Scents booking inquiries.',
};

export default function TermsOfServicePage() {
  return (
    <LegalPage
      eyebrow="Using our website"
      title="Terms of Service"
      intro="These terms apply when you browse or shop at Exousia & Co. or submit an Event Scents booking inquiry. By using the website, you agree to use it lawfully and provide accurate information for your requests."
      sections={[
        {
          title: 'Products, prices, and availability',
          content: <p>We make reasonable efforts to show product descriptions, prices, and availability accurately. Product images and screen colors may vary. Prices, promotions, and stock can change; an order is subject to confirmation and availability. If we cannot fulfill a confirmed order or need to correct a material listing error, we will contact you to discuss the next step.</p>,
        },
        {
          title: 'Orders and payment',
          content: <p>Please provide accurate contact and delivery details when ordering. The checkout may ask for a payment reference or proof for manual GCash or Maya verification. An order is not treated as paid until payment is verified. Keep your order or tracking details for support, and do not share your account passwords or payment PINs.</p>,
        },
        {
          title: 'Delivery',
          content: <p>Delivery charges and available regions are shown during checkout and may depend on the order and destination. Delivery estimates are not guarantees and may be affected by courier operations, weather, or other circumstances outside our control. Please make sure someone can receive the parcel at the address provided.</p>,
        },
        {
          title: 'Damaged or incorrect items',
          content: <p>If an order arrives damaged or contains an item different from what you ordered, email <a className="font-semibold text-[#8A0303] underline dark:text-[#E0C27A]" href="mailto:orders@exousiaandco.com">orders@exousiaandco.com</a> with your order details and, where possible, clear photos so we can review it. Remedies are assessed based on the circumstances and applicable consumer protection laws. This section does not remove any rights you have under applicable law.</p>,
        },
        {
          title: 'Event Scents booking inquiries',
          content: <p>Submitting the Event Scents form sends an inquiry; it does not by itself reserve a date or confirm a booking. A booking is confirmed only after Exousia & Co. contacts you and both sides agree on availability and arrangements. Please provide accurate event and contact details.</p>,
        },
        {
          title: 'Website use and content',
          content: <p>Do not misuse the website, attempt unauthorized access, interfere with its operation, or submit unlawful, misleading, or infringing material. Product names, descriptions, images, branding, and other site content belong to Exousia & Co. or their respective owners and may not be reused without permission.</p>,
        },
        {
          title: 'Changes and applicable rights',
          content: <p>We may update these terms as the website and services change; the current version and effective date will appear here. These terms are subject to applicable laws and do not limit consumer rights that cannot legally be waived.</p>,
        },
      ]}
    />
  );
}
