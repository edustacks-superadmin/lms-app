const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });
dotenv.config();

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function updateTrigger() {
  console.log('Updating handle_new_user function in database...');

  const sql = `
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_role text;
  v_first_name text;
  v_last_name text;
  v_display_name text;
  v_username text;
  v_base_username text;
  v_counter int;
  v_institute_id int;
  v_phone text;
  v_gender text;
  v_birth_date date;
  v_city text;
  v_state text;
  v_address1 text;
  v_address2 text;
  v_zip text;
  v_dob_str text;
BEGIN
  v_role := COALESCE(new.raw_user_meta_data->>'role', 'student');
  v_first_name := COALESCE(new.raw_user_meta_data->>'first_name', '');
  v_last_name := COALESCE(new.raw_user_meta_data->>'last_name', '');
  
  -- Extract Profile Fields
  v_phone := COALESCE(
    new.raw_user_meta_data->>'phone_number',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'mobile',
    new.phone
  );
  v_gender := COALESCE(new.raw_user_meta_data->>'gender', NULL);
  v_city := COALESCE(new.raw_user_meta_data->>'city', NULL);
  v_state := COALESCE(new.raw_user_meta_data->>'state', NULL);
  v_address1 := COALESCE(new.raw_user_meta_data->>'address1', new.raw_user_meta_data->>'address', NULL);
  v_address2 := COALESCE(new.raw_user_meta_data->>'address2', NULL);
  v_zip := COALESCE(new.raw_user_meta_data->>'zip', new.raw_user_meta_data->>'pincode', new.raw_user_meta_data->>'zipcode', NULL);

  -- Safe Date Parsing
  v_dob_str := COALESCE(new.raw_user_meta_data->>'birth_date', new.raw_user_meta_data->>'dob', NULL);
  IF v_dob_str IS NOT NULL AND v_dob_str != '' THEN
    BEGIN
      v_birth_date := v_dob_str::date;
    EXCEPTION WHEN OTHERS THEN
      v_birth_date := NULL;
    END;
  ELSE
    v_birth_date := NULL;
  END IF;

  -- Generate Display Name
  IF v_first_name = '' AND v_last_name = '' THEN
      v_display_name := new.email;
  ELSE
      v_display_name := TRIM(v_first_name || ' ' || v_last_name);
  END IF;

  -- Generate Unique Username
  v_base_username := SPLIT_PART(new.email, '@', 1);
  v_username := v_base_username;
  v_counter := 1;
  
  WHILE EXISTS (SELECT 1 FROM public.members WHERE username = v_username) LOOP
      v_username := v_base_username || v_counter;
      v_counter := v_counter + 1;
  END LOOP;

  -- Try to preserve Institute ID if it exists
  BEGIN
    SELECT id INTO v_institute_id FROM public.institute_settings LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_institute_id := NULL;
  END;

  IF v_institute_id IS NULL THEN
      v_institute_id := 10;
  END IF;

  -- Check if member with this email already exists (Legacy User Claim)
  IF EXISTS (SELECT 1 FROM public.members WHERE email = new.email) THEN
      UPDATE public.members 
      SET auth_user_id = new.id,
          phone_number = COALESCE(public.members.phone_number, v_phone),
          birth_date = COALESCE(public.members.birth_date, v_birth_date),
          gender = COALESCE(public.members.gender, v_gender),
          city = COALESCE(public.members.city, v_city),
          state = COALESCE(public.members.state, v_state),
          address1 = COALESCE(public.members.address1, v_address1),
          address2 = COALESCE(public.members.address2, v_address2),
          zip = COALESCE(public.members.zip, v_zip),
          updated_at = NOW(),
          status = 'active'
      WHERE email = new.email;
  ELSE
      -- Insert new member
      INSERT INTO public.members (
        auth_user_id, 
        email, 
        role, 
        first_name, 
        last_name, 
        display_name, 
        username,     
        institute_id,
        phone_number,
        birth_date,
        gender,
        city,
        state,
        address1,
        address2,
        zip,
        custom_data,
        is_active,
        status,
        created_at, 
        updated_at
      )
      VALUES (
        new.id,      
        new.email, 
        v_role, 
        v_first_name, 
        v_last_name, 
        v_display_name, 
        v_username,
        v_institute_id,
        v_phone,
        v_birth_date,
        v_gender,
        v_city,
        v_state,
        v_address1,
        v_address2,
        v_zip,
        COALESCE(new.raw_user_meta_data, '{}'::jsonb),
        true,
        'active',
        NOW(), 
        NOW()
      );
  END IF;
  
  RETURN new;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Database error saving new user: % (State: %)', SQLERRM, SQLSTATE;
END;
$function$;
  `;

  await prisma.$executeRawUnsafe(sql);
  console.log('Successfully updated handle_new_user trigger function!');
  await prisma.$disconnect();
}

updateTrigger().catch(console.error);
