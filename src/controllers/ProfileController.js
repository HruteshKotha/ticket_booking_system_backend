const { User, UserProfile, UserPreference } = require('../models');

class ProfileController {
  static async getProfile(req, res, next) {
    try {
      const user = await User.findByPk(req.user.user_id, {
        include: [
          { model: UserProfile, as: 'profile' },
          { model: UserPreference, as: 'preferences' },
        ],
        attributes: { exclude: ['password_hash'] },
      });
      return res.json({ success: true, data: user });
    } catch (error) { next(error); }
  }

  static async updateProfile(req, res, next) {
    try {
      const {
        full_name,
        email,
        profile_image_url,
        date_of_birth,
        gender,
        preferred_city,
        notify_booking,
        notify_offers,
        notify_reminders,
      } = req.body;

      if (email) await User.update({ email }, { where: { user_id: req.user.user_id } });

      const profileFields = { user_id: req.user.user_id };
      if (full_name !== undefined) profileFields.full_name = full_name;
      if (profile_image_url !== undefined) profileFields.profile_image_url = profile_image_url;
      if (date_of_birth !== undefined) profileFields.date_of_birth = date_of_birth;
      if (gender !== undefined) profileFields.gender = gender;
      await UserProfile.upsert(profileFields);

      const prefFields = { user_id: req.user.user_id };
      if (preferred_city !== undefined) prefFields.preferred_city = preferred_city;
      if (notify_booking !== undefined) prefFields.notify_booking = notify_booking;
      if (notify_offers !== undefined) prefFields.notify_offers = notify_offers;
      if (notify_reminders !== undefined) prefFields.notify_reminders = notify_reminders;
      await UserPreference.upsert(prefFields);

      return res.json({ success: true, message: 'Profile updated' });
    } catch (error) { next(error); }
  }

  static async deleteAccount(req, res, next) {
    try {
      await User.update(
        { account_status: 'DELETION_PENDING' },
        { where: { user_id: req.user.user_id } }
      );
      return res.json({ success: true, message: 'Account deletion requested. Processing will complete within 30 days.' });
    } catch (error) { next(error); }
  }
}

module.exports = ProfileController;
