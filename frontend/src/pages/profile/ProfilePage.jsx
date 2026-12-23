import { useCallback, useState } from "react";
import {
  FaCheckCircle,
  FaEdit,
  FaEnvelope,
  FaExclamationTriangle,
  FaHashtag,
  FaHome,
  FaMapMarkerAlt,
  FaPhone,
  FaShieldAlt,
  FaUser,
} from "react-icons/fa";
import { toast } from "react-toastify";

import { ErrorState, Field, FormActions, LoadingState, Modal, PageHeader } from "../../components/ui/UI";
import useAuth from "../../hooks/useAuth";
import useResource from "../../hooks/useResource";
import { getApiError } from "../../services/api";
import authService from "../../services/authService";
import evService from "../../services/evService";
import { titleCase } from "../../utils/format";

const emptyProfileForm = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
};

function ProfilePage() {
  const { updateUser } = useAuth();
  const loader = useCallback(() => evService.getProfile(), []);
  const { data, loading, error, refresh } = useResource(loader);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [form, setForm] = useState(emptyProfileForm);
  const [saving, setSaving] = useState(false);

  const openEditModal = () => {
    setForm({
      first_name: data.first_name || "",
      last_name: data.last_name || "",
      email: data.email || "",
      phone: data.phone || "",
      address: data.address || "",
      city: data.city || "",
      state: data.state || "",
      pincode: data.pincode || "",
    });
    setEditModalOpen(true);
  };

  const change = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await authService.updateProfile(form);
      if (updateUser) {
        updateUser(updated);
      }
      toast.success("Profile updated successfully.");
      setEditModalOpen(false);
      refresh();
    } catch (requestError) {
      toast.error(getApiError(requestError, "Could not update your profile."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading your profile..." />;
  if (error) return <ErrorState message={getApiError(error)} onRetry={refresh} />;

  const fullName = [data.first_name, data.last_name].filter(Boolean).join(" ");
  const displayName = fullName || data.username;
  const initials = fullName
    ? fullName
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : data.username
    ? data.username[0].toUpperCase()
    : "U";

  const details = [
    { icon: <FaUser />, label: "Full Name", value: fullName },
    { icon: <FaEnvelope />, label: "Email Address", value: data.email, link: data.email ? `mailto:${data.email}` : null },
    { icon: <FaPhone />, label: "Phone Number", value: data.phone, link: data.phone ? `tel:${data.phone}` : null },
    { icon: <FaMapMarkerAlt />, label: "City & State", value: [data.city, data.state].filter(Boolean).join(", ") },
    { icon: <FaHome />, label: "Street Address", value: data.address, full: true },
    { icon: <FaHashtag />, label: "Pincode", value: data.pincode },
  ];

  const completed = details.filter((item) => item.value).length;
  const completeness = Math.round((completed / details.length) * 100);

  return (
    <section className="profile-page">
      <PageHeader
        eyebrow="Account Settings"
        title="Profile"
        description="Manage your account details and contact information associated with EV-ChargeX."
        action={
          <button className="primary-button profile-edit-btn-desktop" onClick={openEditModal} type="button">
            <FaEdit /> Edit profile
          </button>
        }
      />

      {/* Identity Summary Card */}
      <article className="profile-identity-card">
        <div className="profile-identity-left">
          <div className="profile-avatar-wrapper">
            {data.profile_image ? (
              <img className="profile-avatar-img" src={data.profile_image} alt={displayName} />
            ) : (
              <div className="profile-avatar-fallback">{initials}</div>
            )}
          </div>

          <div className="profile-identity-info">
            <h2 className="profile-identity-name">{displayName}</h2>
            <span className="profile-identity-username">@{data.username}</span>

            <div className="profile-identity-badges">
              <span className="profile-badge-pill role-badge">
                <FaShieldAlt /> {titleCase(data.role)}
              </span>
              <span className="profile-badge-pill id-badge">
                Account ID #{data.id}
              </span>
              {data.is_verified ? (
                <span className="profile-badge-pill verified">
                  <FaCheckCircle /> Verified
                </span>
              ) : (
                <span className="profile-badge-pill pending">
                  <FaExclamationTriangle /> Not verified
                </span>
              )}
            </div>
          </div>
        </div>
      </article>

      {/* Main Content Layout Grid */}
      <div className="profile-content-grid">
        {/* Contact & Address Information Card */}
        <article className="profile-card profile-contact-card">
          <div className="profile-card-header">
            <div>
              <p className="profile-card-eyebrow">Personal Details</p>
              <h2 className="profile-card-title">Contact & Address Information</h2>
            </div>
          </div>

          <div className="profile-details-grid">
            {details.map((item) => (
              <div
                key={item.label}
                className={`profile-detail-row ${item.full ? "profile-detail-row--full" : ""}`}
              >
                <div className="profile-detail-icon">{item.icon}</div>
                <div className="profile-detail-content">
                  <span className="profile-detail-label">{item.label}</span>
                  <strong className="profile-detail-value">
                    {item.value ? (
                      item.link ? (
                        <a href={item.link}>{item.value}</a>
                      ) : (
                        item.value
                      )
                    ) : (
                      "Not provided"
                    )}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Right Sidebar Stack */}
        <div className="profile-sidebar-stack">
          {/* Profile Completion Card */}
          <article className="profile-card profile-completion-card">
            <div className="profile-card-header">
              <h3 className="profile-card-subtitle">Profile Completion</h3>
              <span className="profile-percentage-badge">{completeness}%</span>
            </div>

            <div
              className="profile-progress-track"
              role="progressbar"
              aria-valuenow={completeness}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="profile-progress-fill" style={{ width: `${completeness}%` }} />
            </div>

            <p className="profile-completion-text">
              {completeness === 100
                ? "Your profile information is complete."
                : "Complete your contact and address details for a seamless charging experience."}
            </p>
          </article>

          {/* Account Overview Card */}
          <article className="profile-card profile-overview-card">
            <div className="profile-card-header">
              <h3 className="profile-card-subtitle">Account Overview</h3>
            </div>

            <div className="profile-overview-list">
              <div className="profile-overview-item">
                <span className="overview-label">User ID</span>
                <strong className="overview-value">#{data.id}</strong>
              </div>
              <div className="profile-overview-item">
                <span className="overview-label">Username</span>
                <strong className="overview-value">@{data.username}</strong>
              </div>
              <div className="profile-overview-item">
                <span className="overview-label">Account Role</span>
                <strong className="overview-value">{titleCase(data.role)}</strong>
              </div>
              <div className="profile-overview-item">
                <span className="overview-label">Verification</span>
                <strong className="overview-value">{data.is_verified ? "Verified" : "Pending"}</strong>
              </div>
              <div className="profile-overview-item">
                <span className="overview-label">Account Status</span>
                <strong className="overview-value status-active">Active</strong>
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {editModalOpen && (
        <Modal
          title="Edit profile"
          description="Update your contact details and home address."
          onClose={() => setEditModalOpen(false)}
        >
          <form className="form-grid" onSubmit={saveProfile}>
            <Field label="First name">
              <input name="first_name" onChange={change} value={form.first_name} />
            </Field>
            <Field label="Last name">
              <input name="last_name" onChange={change} value={form.last_name} />
            </Field>
            <Field label="Email" full>
              <input name="email" onChange={change} required type="email" value={form.email} />
            </Field>
            <Field label="Phone number" full>
              <input name="phone" onChange={change} placeholder="+91 9876543210" value={form.phone} />
            </Field>
            <Field label="Address" full>
              <textarea name="address" onChange={change} rows="2" value={form.address} />
            </Field>
            <Field label="City">
              <input name="city" onChange={change} value={form.city} />
            </Field>
            <Field label="State">
              <input name="state" onChange={change} value={form.state} />
            </Field>
            <Field label="Pincode">
              <input name="pincode" onChange={change} value={form.pincode} />
            </Field>
            <FormActions
              loading={saving}
              onCancel={() => setEditModalOpen(false)}
              submitLabel={saving ? "Saving..." : "Save profile"}
            />
          </form>
        </Modal>
      )}
    </section>
  );
}

export default ProfilePage;
