<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('applicant_profiles', function (Blueprint $table) {
            $table->string('local_first_name', 100)->nullable()->after('first_name');
            $table->string('local_father_name', 100)->nullable()->after('father_name');
            $table->string('local_grandfather_name', 100)->nullable()->after('grandfather_name');
            $table->string('place_of_birth', 100)->nullable()->after('nationality');
            $table->string('local_place_of_birth', 100)->nullable()->after('place_of_birth');
            $table->string('mother_tongue', 100)->nullable()->after('local_place_of_birth');
            $table->string('national_id_number', 50)->nullable()->after('mother_tongue');
            $table->string('marital_status', 50)->nullable()->after('national_id_number');
            $table->string('health_status', 100)->nullable()->after('marital_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('applicant_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'local_first_name',
                'local_father_name',
                'local_grandfather_name',
                'place_of_birth',
                'local_place_of_birth',
                'mother_tongue',
                'national_id_number',
                'marital_status',
                'health_status',
            ]);
        });
    }
};
